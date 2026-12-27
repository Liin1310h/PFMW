using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.Options;
using ExpenseTrackerAPI.Application.Services.Forecast;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ExpenseTrackerAPI.Application.Services;

public sealed partial class ForecastAnalysisService : IForecastAnalysisService
{
    private readonly AppDbContext _context;
    private readonly IForecastDataService _forecastDataService;
    private readonly IMlForecastClient _mlForecastClient;
    private readonly IForecastRecommendationEngine _recommendationEngine;
    private readonly IPlannedExpenseProvider _plannedExpenseProvider;
    private readonly ICurrencyService _currencyService;
    private readonly ForecastCategoryShareOptions _categoryShareOptions;

    public ForecastAnalysisService(
        AppDbContext context,
        IForecastDataService forecastDataService,
        IMlForecastClient mlForecastClient,
        IForecastRecommendationEngine recommendationEngine,
        IPlannedExpenseProvider plannedExpenseProvider,
        ICurrencyService currencyService,
        IOptions<ForecastCategoryShareOptions> categoryShareOptions)
    {
        _context = context;
        _forecastDataService = forecastDataService;
        _mlForecastClient = mlForecastClient;
        _recommendationEngine = recommendationEngine;
        _plannedExpenseProvider = plannedExpenseProvider;
        _currencyService = currencyService;
        _categoryShareOptions =
            categoryShareOptions?.Value
            ?? throw new ArgumentNullException(nameof(categoryShareOptions));
    }

    public async Task<ForecastOverviewDto> GetForecastOverviewAsync(
        int userId,
        ForecastAnalysisQuery query,
        CancellationToken cancellationToken = default)
    {
        if (userId <= 0)
            throw new ArgumentOutOfRangeException(nameof(userId));

        var currency = NormalizeCurrency(query.Currency);

        var trainingData =
            await _forecastDataService.BuildTrainingDatasetAsync(
                userId,
                currency,
                query.HistoryDays,
                query.IncludeTodayInTraining,
                cancellationToken);

        var rateCache =
            new Dictionary<(string From, string To), decimal>();

        var survey = await GetSurveyForMlAsync(
            userId,
            currency,
            rateCache,
            cancellationToken);

        var mlResponse = await _mlForecastClient.ForecastAsync(
            MapMlRequest(
                trainingData,
                query.ForecastDays,
                survey),
            cancellationToken);

        ValidateMlResponse(
            userId,
            currency,
            query.ForecastDays,
            mlResponse);

        var timeZone = ResolveVietnamTimeZone();
        var forecastStart = mlResponse.Forecasts.Min(x => x.Date);
        var forecastEnd = mlResponse.Forecasts.Max(x => x.Date);

        var hasAccounts = await _context.Accounts.AnyAsync(
            x => x.UserId == userId && !x.IsArchived,
            cancellationToken);

        var currentBalance = await GetCurrentBalanceAsync(
            userId,
            currency,
            rateCache,
            cancellationToken);

        var recurringExpenses =
            await _plannedExpenseProvider.GetKnownPlannedExpensesAsync(
                userId,
                forecastStart,
                forecastEnd,
                currency,
                cancellationToken);

        var loanRepayments = await LoanPlannedExpenses.GetAsync(
            _context,
            _currencyService,
            userId,
            forecastStart,
            forecastEnd,
            currency,
            cancellationToken);

        // Kỳ trả nợ làm giảm số dư nhưng không thuộc ngân sách danh mục nào.
        var plannedExpenses = recurringExpenses
            .Concat(loanRepayments)
            .ToList();

        var categoryContext = await BuildCategoryContextAsync(
            userId,
            currency,
            forecastStart,
            forecastEnd,
            query.CategoryLookbackDays,
            mlResponse,
            recurringExpenses,
            timeZone,
            rateCache,
            cancellationToken);

        var knownPlannedByDate = plannedExpenses
            .GroupBy(x => x.Date)
            .ToDictionary(
                group => group.Key,
                group => group.Sum(x => x.Amount));

        var knownPlannedTotal = plannedExpenses.Sum(x => x.Amount);

        var dailyForecasts = mlResponse.Forecasts
            .OrderBy(x => x.Date)
            .Select(x =>
            {
                var planned =
                    knownPlannedByDate.GetValueOrDefault(x.Date);

                return new ForecastDailyOverviewDto
                {
                    Date = x.Date,
                    VariableAmount = RoundMoney(currency, x.Amount),
                    VariableLowerAmount = RoundMoney(
                        currency,
                        x.LowerAmount),
                    VariableUpperAmount = RoundMoney(
                        currency,
                        x.UpperAmount),
                    KnownPlannedAmount = RoundMoney(
                        currency,
                        planned),
                    TotalAmount = RoundMoney(
                        currency,
                        x.Amount + planned),
                    TotalLowerAmount = RoundMoney(
                        currency,
                        x.LowerAmount + planned),
                    TotalUpperAmount = RoundMoney(
                        currency,
                        x.UpperAmount + planned)
                };
            })
            .ToList();

        var safetyBuffer = Math.Max(
            0m,
            currentBalance *
            query.SafetyBufferPercent /
            100m);

        var projectedBalance = currentBalance
            - mlResponse.TotalAmount
            - knownPlannedTotal;

        var projectedBestCaseBalance = currentBalance
            - mlResponse.TotalLowerAmount
            - knownPlannedTotal;

        var projectedWorstCaseBalance = currentBalance
            - mlResponse.TotalUpperAmount
            - knownPlannedTotal;

        // Chưa có tài khoản thì không biết số dư, không thể kết luận là thiếu tiền.
        var centralShortage = hasAccounts
            ? Math.Max(0m, safetyBuffer - projectedBalance)
            : 0m;

        var worstCaseShortage = hasAccounts
            ? Math.Max(0m, safetyBuffer - projectedWorstCaseBalance)
            : 0m;

        var totalBudgetAmount = categoryContext.TotalBudgetAmount;

        var centralBudgetOverrun = categoryContext.Categories.Sum(
            x => x.ProjectedOverBudgetAmount);

        var upperBudgetOverrun = categoryContext.Categories.Sum(
            x => x.ProjectedUpperOverBudgetAmount);

        var criticalBudgetThreshold = Math.Max(
            CurrencyMinimumRiskThreshold(currency),
            totalBudgetAmount * 0.05m);

        var riskLevel = ResolveRiskLevel(
            centralShortage,
            worstCaseShortage,
            centralBudgetOverrun,
            upperBudgetOverrun,
            criticalBudgetThreshold);

        var recommendationResult =
            _recommendationEngine.BuildRecommendations(
                riskLevel,
                centralShortage,
                worstCaseShortage,
                categoryContext.Categories,
                mlResponse.TotalAmount);

        return new ForecastOverviewDto
        {
            UserId = userId,
            Currency = currency,
            GeneratedAt = DateTime.UtcNow,
            RiskLevel = riskLevel,
            RiskSummary = !hasAccounts && riskLevel == ForecastRiskLevel.Safe
                ? "Thêm tài khoản để so mức chi này với số dư của bạn."
                : BuildRiskSummary(
                    riskLevel,
                    centralShortage,
                    worstCaseShortage,
                    centralBudgetOverrun,
                    upperBudgetOverrun),
            Model = MapModelSummary(mlResponse, currency),
            Balance = new ForecastBalanceRiskDto
            {
                HasAccounts = hasAccounts,
                CurrentBalance = RoundMoney(
                    currency,
                    currentBalance),
                SafetyBufferAmount = RoundMoney(
                    currency,
                    safetyBuffer),
                ForecastVariableAmount = RoundMoney(
                    currency,
                    mlResponse.TotalAmount),
                ForecastVariableLowerAmount = RoundMoney(
                    currency,
                    mlResponse.TotalLowerAmount),
                ForecastVariableUpperAmount = RoundMoney(
                    currency,
                    mlResponse.TotalUpperAmount),
                KnownPlannedAmount = RoundMoney(
                    currency,
                    knownPlannedTotal),
                ProjectedBalance = RoundMoney(
                    currency,
                    projectedBalance),
                ProjectedBestCaseBalance = RoundMoney(
                    currency,
                    projectedBestCaseBalance),
                ProjectedWorstCaseBalance = RoundMoney(
                    currency,
                    projectedWorstCaseBalance),
                CentralShortageAmount = RoundMoney(
                    currency,
                    centralShortage),
                WorstCaseShortageAmount = RoundMoney(
                    currency,
                    worstCaseShortage)
            },
            DailyForecasts = dailyForecasts,
            PlannedExpenses = plannedExpenses
                .Select(x => new KnownPlannedExpenseDto
                {
                    RecurringTransactionId = x.RecurringTransactionId,
                    LoanId = x.LoanId,
                    LoanPeriod = x.LoanPeriod,
                    Name = x.Name,
                    Date = x.Date,
                    Amount = RoundMoney(currency, x.Amount),
                    Currency = currency,
                    CategoryId = x.CategoryId,
                    CategoryName = x.CategoryName,
                    AccountId = x.AccountId,
                    AccountName = x.AccountName
                })
                .OrderBy(x => x.Date)
                .ThenBy(x => x.Name)
                .ToList(),
            Categories = categoryContext.Categories,
            Recommendations =
                recommendationResult.Recommendations
                    .Select(x => RoundRecommendation(
                        x,
                        currency))
                    .ToList(),
            RequiredReductionAmount = RoundMoney(
                currency,
                recommendationResult.RequiredReductionAmount),
            RecommendedReductionAmount = RoundMoney(
                currency,
                recommendationResult.RecommendedReductionAmount),
            UncoveredReductionAmount = RoundMoney(
                currency,
                recommendationResult.UncoveredReductionAmount)
        };
    }

    private async Task<MlColdStartSurveyDto?> GetSurveyForMlAsync(
        int userId,
        string targetCurrency,
        IDictionary<(string From, string To), decimal> rateCache,
        CancellationToken cancellationToken)
    {
        var profile = await _context.UserForecastProfiles
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.SurveyCompletedAt != null)
            .Select(x => new ForecastSurveyRow
            {
                MonthlyVariableBudget = x.MonthlyVariableBudget,
                Currency = x.Currency,
                WeekendMultiplier = x.WeekendMultiplier,
                ActiveSpendingDaysPerWeek =
                    x.ActiveSpendingDaysPerWeek
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (profile is null)
            return null;

        var convertedBudget = await ConvertSimpleAmountAsync(
            profile.MonthlyVariableBudget,
            profile.Currency,
            targetCurrency,
            rateCache);

        return new MlColdStartSurveyDto
        {
            MonthlyVariableBudget = RoundMoney(
                targetCurrency,
                convertedBudget),
            WeekendMultiplier = profile.WeekendMultiplier,
            ActiveSpendingDaysPerWeek =
                profile.ActiveSpendingDaysPerWeek
        };
    }

    private async Task<decimal> GetCurrentBalanceAsync(
        int userId,
        string targetCurrency,
        IDictionary<(string From, string To), decimal> rateCache,
        CancellationToken cancellationToken)
    {
        var accounts = await _context.Accounts
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                !x.IsArchived)
            .Select(x => new SimpleMoneyRow
            {
                Amount = x.Balance,
                Currency = x.Currency
            })
            .ToListAsync(cancellationToken);

        decimal total = 0m;

        foreach (var account in accounts)
        {
            total += await ConvertSimpleAmountAsync(
                account.Amount,
                account.Currency,
                targetCurrency,
                rateCache);
        }

        return total;
    }

    private async Task<decimal> ConvertTransactionAmountAsync(
        MoneyTransactionRow row,
        string targetCurrency,
        IDictionary<(string From, string To), decimal> rateCache)
    {
        var sourceCurrency = NormalizeCurrency(row.Currency);

        if (sourceCurrency == targetCurrency)
            return row.Amount;

        if (row.ConvertedAmount.HasValue &&
            !string.IsNullOrWhiteSpace(row.ConvertedCurrency) &&
            NormalizeCurrency(row.ConvertedCurrency) == targetCurrency)
        {
            return row.ConvertedAmount.Value;
        }

        return await ConvertSimpleAmountAsync(
            row.Amount,
            sourceCurrency,
            targetCurrency,
            rateCache);
    }

    private async Task<decimal> ConvertSimpleAmountAsync(
        decimal amount,
        string sourceCurrency,
        string targetCurrency,
        IDictionary<(string From, string To), decimal> rateCache)
    {
        var source = NormalizeCurrency(sourceCurrency);
        var target = NormalizeCurrency(targetCurrency);

        if (source == target)
            return amount;

        var key = (source, target);

        if (!rateCache.TryGetValue(key, out var rate))
        {
            rate = await _currencyService.ConvertAsync(
                1m,
                source,
                target);

            if (rate <= 0m)
                throw new InvalidOperationException(
                    $"Không lấy được tỷ giá {source}/{target}.");

            rateCache[key] = rate;
        }

        return amount * rate;
    }

    private static void ValidateMlResponse(
        int userId,
        string currency,
        int forecastDays,
        MlForecastResponseDto response)
    {
        ArgumentNullException.ThrowIfNull(response);

        if (response.Forecasts is null ||
            response.Forecasts.Count == 0)
        {
            throw new InvalidOperationException(
                "ML service không trả về dữ liệu dự báo.");
        }

        if (response.Validation is null)
        {
            throw new InvalidOperationException(
                "ML service không trả về thông tin đánh giá mô hình.");
        }

        if (response.UserId != userId)
        {
            throw new InvalidOperationException(
            "ML service trả kết quả cho sai người dùng.");
        }

        if (NormalizeCurrency(response.Currency) != currency)
        {
            throw new InvalidOperationException(
            "Đơn vị tiền tệ trong response ML không khớp request.");
        }

        if (response.Forecasts.Count != forecastDays)
        {
            throw new InvalidOperationException(
            $"ML service phải trả đúng {forecastDays} ngày dự báo.");
        }

        if (response.Forecasts
        .GroupBy(x => x.Date)
        .Any(group => group.Count() > 1))
        {
            throw new InvalidOperationException(
            "ML service trả về ngày dự báo bị trùng.");
        }

        if (response.Forecasts.Any(x =>
        x.Amount < 0m ||
        x.LowerAmount < 0m ||
        x.UpperAmount < 0m ||
        x.LowerAmount > x.Amount ||
        x.Amount > x.UpperAmount))
        {
            throw new InvalidOperationException(
            "ML service trả về khoảng dự báo không hợp lệ.");
        }
    }

    private static MlForecastRequestDto MapMlRequest(
        ForecastTrainingDatasetDto trainingData,
        int forecastDays,
        MlColdStartSurveyDto? survey)
    {
        var excludedTransactions =
            Math.Max(
                0,
                trainingData.Statistics.TotalExpenseTransactions -
                trainingData.Statistics.IncludedTransactions);

        return new MlForecastRequestDto
        {
            UserId = trainingData.UserId,
            Currency = trainingData.Currency,
            FromDate = trainingData.FromDate,
            ToDate = trainingData.ToDate,
            CalendarDayCount = trainingData.CalendarDayCount,
            NonZeroDayCount = trainingData.NonZeroDayCount,
            Readiness = (int)trainingData.Readiness,
            ReadinessReason = trainingData.ReadinessReason,
            ForecastDays = forecastDays,
            Survey = survey,
            Statistics = new MlForecastDatasetStatisticsDto
            {
                TotalExpenseTransactions =
                    trainingData.Statistics.TotalExpenseTransactions,
                IncludedTransactions =
                    trainingData.Statistics.IncludedTransactions,
                ExcludedRecurringTransactions =
                    trainingData.Statistics.ExcludedRecurringTransactions,
                ExcludedExceptionalTransactions =
                    trainingData.Statistics.ExcludedExceptionalTransactions,
                ExcludedMandatoryTransactions =
                    trainingData.Statistics.ExcludedMandatoryTransactions,
                ExcludedLoanTransactions =
                    trainingData.Statistics.ExcludedLoanTransactions,
                ExcludedMissingCategoryTransactions =
                    trainingData.Statistics
                        .ExcludedMissingCategoryTransactions,
                ExcludedTransactions = excludedTransactions
            },
            DailySpending = trainingData.DailySpending
                .Select(x => new MlDailySpendingPointDto
                {
                    Date = x.Date,
                    Amount = x.Amount
                })
                .ToList()
        };
    }

    private static ForecastModelSummaryDto MapModelSummary(
        MlForecastResponseDto response,
        string currency)
    {
        return new ForecastModelSummaryDto
        {
            ModelUsed = response.ModelUsed,
            SelectionReason = response.SelectionReason,
            HistoryDayCount = response.HistoryDayCount,
            NonZeroDayCount = response.NonZeroDayCount,
            ClippedOutlierCount = response.ClippedOutlierCount,
            OutlierUpperBound = response.OutlierUpperBound.HasValue
                ? RoundMoney(
                    currency,
                    response.OutlierUpperBound.Value)
                : null,
            ValidationDays = response.Validation.ValidationDays,
            BaselineMae = response.Validation.BaselineMae.HasValue
                ? RoundMoney(
                    currency,
                    response.Validation.BaselineMae.Value)
                : null,
            BaselineWape = response.Validation.BaselineWape,
            ProphetMae = response.Validation.ProphetMae.HasValue
                ? RoundMoney(
                    currency,
                    response.Validation.ProphetMae.Value)
                : null,
            ProphetWape = response.Validation.ProphetWape,
            MlCacheHit = response.CacheHit
        };
    }

    private static ForecastRecommendationDto RoundRecommendation(
        ForecastRecommendationDto source,
        string currency)
    {
        return new ForecastRecommendationDto
        {
            CategoryId = source.CategoryId,
            CategoryName = source.CategoryName,
            SpendingPriority = source.SpendingPriority,
            RecommendationScore = source.RecommendationScore,
            ProjectedVariableAmount = RoundMoney(
                currency,
                source.ProjectedVariableAmount),
            RecommendedReductionAmount = RoundMoney(
                currency,
                source.RecommendedReductionAmount),
            RecommendedReductionPercent = decimal.Round(
                source.RecommendedReductionPercent,
                1,
                MidpointRounding.AwayFromZero),
            Reason = source.Reason
        };
    }

    private static ForecastRiskLevel ResolveRiskLevel(
        decimal centralBalanceShortage,
        decimal worstCaseBalanceShortage,
        decimal centralBudgetOverrun,
        decimal upperBudgetOverrun,
        decimal criticalBudgetThreshold)
    {
        if (centralBalanceShortage > 0m ||
            centralBudgetOverrun >= criticalBudgetThreshold)
        {
            return ForecastRiskLevel.Critical;
        }

        if (centralBudgetOverrun > 0m ||
            worstCaseBalanceShortage > 0m ||
            upperBudgetOverrun > 0m)
        {
            return ForecastRiskLevel.Warning;
        }

        return ForecastRiskLevel.Safe;
    }

    private static string BuildRiskSummary(
        ForecastRiskLevel level,
        decimal centralBalanceShortage,
        decimal worstCaseBalanceShortage,
        decimal centralBudgetOverrun,
        decimal upperBudgetOverrun)
    {
        return level switch
        {
            ForecastRiskLevel.Critical
                when centralBalanceShortage > 0m =>
                "Mức chi dự kiến có thể làm số dư thấp hơn vùng an toàn.",

            ForecastRiskLevel.Critical =>
                "Mức chi dự kiến làm một hoặc nhiều danh mục vượt ngân sách đáng kể.",

            ForecastRiskLevel.Warning
                when worstCaseBalanceShortage > 0m =>
                "Kịch bản chi tiêu cao có thể làm số dư thấp hơn vùng an toàn.",

            ForecastRiskLevel.Warning
                when centralBudgetOverrun > 0m =>
                "Một số danh mục có nguy cơ vượt ngân sách theo dự báo trung tâm.",

            ForecastRiskLevel.Warning
                when upperBudgetOverrun > 0m =>
                "Kịch bản chi tiêu cao có thể làm một số danh mục vượt ngân sách.",

            _ =>
                "Mức chi dự kiến đang nằm trong giới hạn ngân sách và số dư."
        };
    }

    private static List<DateOnly> GetPeriodStarts(
        DateOnly from,
        DateOnly to)
    {
        var result = new List<DateOnly>();
        var current = new DateOnly(from.Year, from.Month, 1);
        var end = new DateOnly(to.Year, to.Month, 1);

        while (current <= end)
        {
            result.Add(current);
            current = current.AddMonths(1);
        }

        return result;
    }

    private static decimal RoundMoney(
        string currency,
        decimal amount)
    {
        var digits = currency switch
        {
            "VND" or "JPY" or "KRW" => 0,
            _ => 2
        };

        return decimal.Round(
            amount,
            digits,
            MidpointRounding.AwayFromZero);
    }

    private static decimal CurrencyMinimumRiskThreshold(
        string currency)
    {
        return currency switch
        {
            "VND" => 100_000m,
            "JPY" => 1_000m,
            "KRW" => 10_000m,
            _ => 10m
        };
    }

    private static DateTime LocalDateStartToUtc(
        DateOnly date,
        TimeZoneInfo timeZone)
    {
        var local = DateTime.SpecifyKind(
            date.ToDateTime(TimeOnly.MinValue),
            DateTimeKind.Unspecified);

        return TimeZoneInfo.ConvertTimeToUtc(local, timeZone);
    }

    private static DateTime EnsureUtc(DateTime value)
    {
        return value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
    }

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        foreach (var id in new[]
                 {
                     "Asia/Bangkok",
                     "SE Asia Standard Time"
                 })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }

    private static string NormalizeCurrency(string? currency)
    {
        if (string.IsNullOrWhiteSpace(currency))
            return "VND";

        var normalized = currency.Trim().ToUpperInvariant();

        if (normalized.Length is < 3 or > 10)
            throw new ArgumentException(
                "Đơn vị tiền tệ không hợp lệ.",
                nameof(currency));

        return normalized;
    }

    private sealed class CategoryContextResult
    {
        public List<CategoryForecastRiskDto> Categories { get; init; } = [];
        public decimal TotalBudgetAmount { get; init; }
    }

    private sealed class MoneyTransactionRow
    {
        public DateTime TransactionDate { get; init; }
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
        public decimal? ConvertedAmount { get; init; }
        public string? ConvertedCurrency { get; init; }
        public int CategoryId { get; init; }
    }

    private sealed class BudgetRow
    {
        public int CategoryId { get; init; }
        public DateOnly PeriodStart { get; init; }
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
    }

    private sealed class CategoryRow
    {
        public int Id { get; init; }
        public string Name { get; init; } = string.Empty;
        public int? ParentCategoryId { get; init; }
        public bool IsArchived { get; init; }
        public SpendingPriority SpendingPriority { get; init; }
    }

    private sealed class ForecastSurveyRow
    {
        public decimal MonthlyVariableBudget { get; init; }
        public string Currency { get; init; } = "VND";
        public decimal WeekendMultiplier { get; init; }
        public int ActiveSpendingDaysPerWeek { get; init; }
    }

    private sealed class SimpleMoneyRow
    {
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
    }

    private sealed class PeriodVariableAmount
    {
        public decimal Central { get; init; }
        public decimal Upper { get; init; }
    }
}