using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Services.Forecast;
using ExpenseTrackerAPI.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Dự báo số dư theo khoảng: số dư hiện tại + khoản thu đều đặn
/// - khoản định kỳ - kỳ trả nợ - chi biến động (AIServer mô phỏng).
/// </summary>
public sealed partial class ForecastAnalysisService
{
    private const decimal BalanceConfidence = 0.8m;

    public async Task<BalanceForecastDto> GetBalanceForecastAsync(
        int userId,
        BalanceForecastQuery query,
        CancellationToken cancellationToken = default)
    {
        var (result, request) = await PrepareBalanceForecastAsync(
            userId,
            query.Currency,
            query.HorizonDays,
            query.HistoryDays,
            query.TargetDate,
            cancellationToken);

        // Chưa có tài khoản thì không biết số dư, dự báo không có ý nghĩa.
        if (request is null)
            return result;

        var response = await _mlForecastClient.BalanceForecastAsync(
            request,
            cancellationToken);

        ValidateBalanceResponse(
            userId,
            request.Currency,
            request.AsOfDate.AddDays(1),
            request.HorizonDays,
            response.UserId,
            response.Currency,
            ToOutcome(response));

        var outcome = MapOutcome(request.Currency, ToOutcome(response));

        result.Method = response.Method;
        result.Reliability = response.Reliability;
        result.Warnings = response.Warnings;
        result.Points = outcome.Points;
        result.Target = outcome.Target;
        result.LowestBalance = outcome.LowestBalance;
        result.ProbabilityEverNegative = outcome.ProbabilityEverNegative;

        return result;
    }

    /// <summary>
    /// Gom số dư, khoản đã biết và lịch sử chi để gửi AIServer.
    /// Request trả về null khi người dùng chưa có tài khoản.
    /// </summary>
    private async Task<(BalanceForecastDto Result, MlBalanceForecastRequestDto? Request)>
        PrepareBalanceForecastAsync(
            int userId,
            string? requestedCurrency,
            int horizonDays,
            int historyDays,
            DateOnly? targetDate,
            CancellationToken cancellationToken)
    {
        if (userId <= 0)
            throw new ArgumentOutOfRangeException(nameof(userId));

        var currency = NormalizeCurrency(requestedCurrency);
        var today = VietnamTime.Today;
        var fromDate = today.AddDays(1);
        var toDate = today.AddDays(horizonDays);

        if (targetDate.HasValue &&
            (targetDate.Value < fromDate ||
             targetDate.Value > toDate))
        {
            throw new ArgumentException(
                "Ngày cần xem phải nằm trong khoảng dự báo.",
                "query");
        }

        var rateCache =
            new Dictionary<(string From, string To), decimal>();

        var hasAccounts = await _context.Accounts.AnyAsync(
            x => x.UserId == userId && !x.IsArchived,
            cancellationToken);

        var currentBalance = await GetCurrentBalanceAsync(
            userId,
            currency,
            rateCache,
            cancellationToken);

        var scheduledFlows = await BuildScheduledFlowsAsync(
            userId,
            currency,
            today,
            fromDate,
            toDate,
            rateCache,
            cancellationToken);

        var result = new BalanceForecastDto
        {
            Currency = currency,
            GeneratedAt = DateTime.UtcNow,
            HasAccounts = hasAccounts,
            CurrentBalance = RoundMoney(currency, currentBalance),
            HorizonDays = horizonDays,
            Confidence = BalanceConfidence,
            ScheduledFlows = scheduledFlows
        };

        if (!hasAccounts)
            return (result, null);

        var trainingData =
            await _forecastDataService.BuildTrainingDatasetAsync(
                userId,
                currency,
                historyDays,
                false,
                cancellationToken);

        var survey = await GetSurveyForMlAsync(
            userId,
            currency,
            rateCache,
            cancellationToken);

        var dailySpending = trainingData.DailySpending
            .Where(x => x.Date <= today)
            .Select(x => new MlDailySpendingPointDto
            {
                Date = x.Date,
                Amount = x.Amount
            })
            .ToList();

        // AIServer cần ít nhất một ngày lịch sử.
        if (dailySpending.Count == 0)
        {
            dailySpending.Add(new MlDailySpendingPointDto
            {
                Date = today,
                Amount = 0m
            });
        }

        var request = new MlBalanceForecastRequestDto
        {
            UserId = userId,
            Currency = currency,
            AsOfDate = today,
            CurrentBalance = currentBalance,
            DailySpending = dailySpending,
            ScheduledFlows = scheduledFlows
                .Select(x => new MlScheduledFlowDto
                {
                    Date = x.Date,
                    Amount = x.Amount,
                    Kind = x.Kind,
                    Label = x.Name
                })
                .ToList(),
            HorizonDays = horizonDays,
            Confidence = BalanceConfidence,
            TargetDate = targetDate,
            Survey = survey
        };

        return (result, request);
    }

    private static MlBalanceOutcomeDto ToOutcome(
        MlBalanceForecastResponseDto response)
    {
        return new MlBalanceOutcomeDto
        {
            Points = response.Points,
            Target = response.Target,
            LowestBalance = response.LowestBalance,
            ProbabilityEverNegative = response.ProbabilityEverNegative
        };
    }

    private static BalanceOutcomeDto MapOutcome(
        string currency,
        MlBalanceOutcomeDto outcome)
    {
        return new BalanceOutcomeDto
        {
            Points = outcome.Points
                .OrderBy(x => x.Date)
                .Select(x => MapBalancePoint(currency, x))
                .ToList(),
            Target = MapBalancePoint(currency, outcome.Target),
            LowestBalance = new BalanceRangeDto
            {
                Lower = RoundMoney(currency, outcome.LowestBalance.Lower),
                Median = RoundMoney(currency, outcome.LowestBalance.Median),
                Upper = RoundMoney(currency, outcome.LowestBalance.Upper)
            },
            ProbabilityEverNegative = outcome.ProbabilityEverNegative
        };
    }

    private async Task<List<BalanceScheduledFlowDto>>
        BuildScheduledFlowsAsync(
            int userId,
            string currency,
            DateOnly today,
            DateOnly fromDate,
            DateOnly toDate,
            IDictionary<(string From, string To), decimal> rateCache,
            CancellationToken cancellationToken)
    {
        var recurringExpenses =
            await _plannedExpenseProvider.GetKnownPlannedExpensesAsync(
                userId,
                fromDate,
                toDate,
                currency,
                cancellationToken);

        var loanRepayments = await LoanPlannedExpenses.GetAsync(
            _context,
            _currencyService,
            userId,
            fromDate,
            toDate,
            currency,
            cancellationToken);

        var incomes = await EstimateRegularIncomeAsync(
            userId,
            currency,
            today,
            fromDate,
            toDate,
            rateCache,
            cancellationToken);

        return incomes
            .Select(x => new BalanceScheduledFlowDto
            {
                Date = x.Date,
                Amount = RoundMoney(currency, x.Amount),
                Kind = "income",
                Name = x.Name,
                IsEstimated = true
            })
            .Concat(recurringExpenses.Select(x => new BalanceScheduledFlowDto
            {
                Date = x.Date,
                Amount = -RoundMoney(currency, x.Amount),
                Kind = "recurring",
                Name = x.Name
            }))
            .Concat(loanRepayments.Select(x => new BalanceScheduledFlowDto
            {
                Date = x.Date,
                Amount = -RoundMoney(currency, x.Amount),
                Kind = "loan",
                Name = x.Name
            }))
            .OrderBy(x => x.Date)
            .ThenBy(x => x.Name)
            .ToList();
    }

    private async Task<IReadOnlyList<EstimatedIncome>>
        EstimateRegularIncomeAsync(
            int userId,
            string currency,
            DateOnly today,
            DateOnly fromDate,
            DateOnly toDate,
            IDictionary<(string From, string To), decimal> rateCache,
            CancellationToken cancellationToken)
    {
        var firstMonth = new DateOnly(today.Year, today.Month, 1)
            .AddMonths(-RegularIncomeEstimator.LookbackMonths);
        var fromUtc = VietnamTime.StartOfDayUtc(firstMonth);

        var rows = await _context.Transactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.Type == TransactionType.Income &&
                x.ForecastTreatment != ForecastTreatment.Exceptional &&
                x.TransactionDate >= fromUtc)
            .Select(x => new
            {
                x.TransactionDate,
                x.Amount,
                x.Currency,
                x.ConvertedAmount,
                x.ConvertedCurrency,
                CategoryId = x.UserCategoryId ?? 0,
                CategoryName = x.UserCategory != null
                    ? x.UserCategory.Name
                    : string.Empty
            })
            .ToListAsync(cancellationToken);

        var entries = new List<IncomeEntry>();

        foreach (var row in rows)
        {
            var amount = await ConvertTransactionAmountAsync(
                new MoneyTransactionRow
                {
                    TransactionDate = row.TransactionDate,
                    Amount = row.Amount,
                    Currency = row.Currency,
                    ConvertedAmount = row.ConvertedAmount,
                    ConvertedCurrency = row.ConvertedCurrency,
                    CategoryId = row.CategoryId
                },
                currency,
                rateCache);

            entries.Add(new IncomeEntry(
                VietnamTime.ToDate(row.TransactionDate),
                amount,
                row.CategoryId,
                row.CategoryName));
        }

        return RegularIncomeEstimator.Estimate(
            entries,
            today,
            fromDate,
            toDate);
    }

    private static BalanceForecastPointDto MapBalancePoint(
        string currency,
        MlBalancePointDto point)
    {
        return new BalanceForecastPointDto
        {
            Date = point.Date,
            Lower = RoundMoney(currency, point.Lower),
            Median = RoundMoney(currency, point.Median),
            Upper = RoundMoney(currency, point.Upper),
            ProbabilityNegative = point.ProbabilityNegative
        };
    }

    private static void ValidateBalanceResponse(
        int userId,
        string currency,
        DateOnly fromDate,
        int horizonDays,
        int responseUserId,
        string responseCurrency,
        MlBalanceOutcomeDto outcome)
    {
        ArgumentNullException.ThrowIfNull(outcome);

        if (responseUserId != userId)
        {
            throw new InvalidOperationException(
                "ML service trả kết quả cho sai người dùng.");
        }

        if (NormalizeCurrency(responseCurrency) != currency)
        {
            throw new InvalidOperationException(
                "Đơn vị tiền tệ trong response ML không khớp request.");
        }

        if (outcome.Points is null ||
            outcome.Points.Count != horizonDays ||
            outcome.Target is null ||
            outcome.LowestBalance is null)
        {
            throw new InvalidOperationException(
                $"ML service phải trả đúng {horizonDays} ngày dự báo số dư.");
        }

        var expectedDates = Enumerable.Range(0, horizonDays)
            .Select(fromDate.AddDays)
            .ToHashSet();

        if (!outcome.Points.All(x => expectedDates.Contains(x.Date)) ||
            outcome.Points.Select(x => x.Date).Distinct().Count() !=
            horizonDays)
        {
            throw new InvalidOperationException(
                "ML service trả về ngày dự báo số dư không khớp request.");
        }

        if (outcome.Points.Append(outcome.Target).Any(x =>
                x.Lower > x.Median ||
                x.Median > x.Upper ||
                x.ProbabilityNegative < 0m ||
                x.ProbabilityNegative > 1m))
        {
            throw new InvalidOperationException(
                "ML service trả về khoảng số dư không hợp lệ.");
        }
    }
}
