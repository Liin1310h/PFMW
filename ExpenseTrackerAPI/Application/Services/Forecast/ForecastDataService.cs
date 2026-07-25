using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class ForecastDataService : IForecastDataService
{
    private const int MinimumHistoryDaysForBaseline = 14;
    private const int MinimumHistoryDaysForProphet = 42;
    private const int MinimumNonZeroDaysForProphet = 14;

    private readonly AppDbContext _context;
    private readonly ICurrencyService _currencyService;

    public ForecastDataService(
        AppDbContext context,
        ICurrencyService currencyService)
    {
        _context = context;
        _currencyService = currencyService;
    }

    public async Task<ForecastTrainingDatasetDto> BuildTrainingDatasetAsync(
        int userId,
        string targetCurrency,
        int historyDays = 365,
        bool includeToday = false,
        CancellationToken cancellationToken = default)
    {
        if (userId <= 0)
            throw new ArgumentOutOfRangeException(nameof(userId));

        if (historyDays is < 7 or > 1095)
            throw new ArgumentOutOfRangeException(
                nameof(historyDays),
                "Số ngày lịch sử phải nằm trong khoảng 7 đến 1095 ngày.");

        var currency = NormalizeCurrency(targetCurrency);
        var timeZone = ResolveVietnamTimeZone();

        var nowLocal = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.UtcNow,
            timeZone);

        var toDate = DateOnly.FromDateTime(
            includeToday
                ? nowLocal.Date
                : nowLocal.Date.AddDays(-1));

        var fromDate = toDate.AddDays(-(historyDays - 1));
        var fromUtc = LocalDateStartToUtc(fromDate, timeZone);
        var toUtcExclusive = LocalDateStartToUtc(
            toDate.AddDays(1),
            timeZone);

        var rows = await _context.Transactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.Type == TransactionType.Expense &&
                x.TransactionDate >= fromUtc &&
                x.TransactionDate < toUtcExclusive)
            .Select(x => new ForecastTransactionRow
            {
                TransactionDate = x.TransactionDate,
                Amount = x.Amount,
                Currency = x.Currency,
                ConvertedAmount = x.ConvertedAmount,
                ConvertedCurrency = x.ConvertedCurrency,
                LoanId = x.LoanId,
                ForecastTreatment = x.ForecastTreatment,
                UserCategoryId = x.UserCategoryId,
                SpendingPriority = x.UserCategory != null
                    ? x.UserCategory.SpendingPriority
                    : null
            })
            .ToListAsync(cancellationToken);

        /*
         * Không được coi toàn bộ HistoryDays là lịch sử thực tế.
         * Với người dùng mới, các ngày trước giao dịch đầu tiên không phải
         * dữ liệu quan sát mà chỉ là phần đệm do query yêu cầu.
         */
        var observedFromDate = rows.Count == 0
            ? toDate
            : rows
                .Select(row =>
                    DateOnly.FromDateTime(
                        TimeZoneInfo.ConvertTimeFromUtc(
                            EnsureUtc(row.TransactionDate),
                            timeZone)))
                .Min();

        if (observedFromDate < fromDate)
            observedFromDate = fromDate;

        var effectiveHistoryDays =
            toDate.DayNumber -
            observedFromDate.DayNumber +
            1;

        var statistics = new ForecastDatasetStatisticsDto
        {
            TotalExpenseTransactions = rows.Count
        };

        var includedRows = new List<ForecastTransactionRow>();

        foreach (var row in rows)
        {
            if (row.LoanId != null)
            {
                statistics.ExcludedLoanTransactions++;
                continue;
            }

            if (row.UserCategoryId == null || row.SpendingPriority == null)
            {
                statistics.ExcludedMissingCategoryTransactions++;
                continue;
            }

            if (row.ForecastTreatment == ForecastTreatment.RecurringKnown)
            {
                statistics.ExcludedRecurringTransactions++;
                continue;
            }

            if (row.ForecastTreatment == ForecastTreatment.Exceptional)
            {
                statistics.ExcludedExceptionalTransactions++;
                continue;
            }

            if (row.SpendingPriority == SpendingPriority.Mandatory)
            {
                statistics.ExcludedMandatoryTransactions++;
                continue;
            }

            includedRows.Add(row);
        }

        statistics.IncludedTransactions = includedRows.Count;

        var amountByDate = new Dictionary<DateOnly, decimal>();
        var conversionRateCache =
            new Dictionary<(string From, string To), decimal>();

        foreach (var row in includedRows)
        {
            cancellationToken.ThrowIfCancellationRequested();

            var localDateTime = TimeZoneInfo.ConvertTimeFromUtc(
                EnsureUtc(row.TransactionDate),
                timeZone);

            var localDate = DateOnly.FromDateTime(localDateTime);
            var convertedAmount = await ConvertAmountAsync(
                row,
                currency,
                conversionRateCache);

            amountByDate[localDate] =
                amountByDate.GetValueOrDefault(localDate) + convertedAmount;
        }

        var dailySpending = new List<DailySpendingPointDto>(effectiveHistoryDays);

        for (var date = observedFromDate; date <= toDate; date = date.AddDays(1))
        {
            var amount = decimal.Round(
                amountByDate.GetValueOrDefault(date),
                2,
                MidpointRounding.AwayFromZero);

            dailySpending.Add(new DailySpendingPointDto
            {
                Date = date,
                Amount = amount
            });
        }

        var nonZeroDayCount = dailySpending.Count(x => x.Amount > 0);
        var readiness = ResolveReadiness(
            dailySpending.Count,
            nonZeroDayCount);

        return new ForecastTrainingDatasetDto
        {
            UserId = userId,
            Currency = currency,
            FromDate = observedFromDate,
            ToDate = toDate,
            CalendarDayCount = dailySpending.Count,
            NonZeroDayCount = nonZeroDayCount,
            Readiness = readiness.Level,
            ReadinessReason = readiness.Reason,
            Statistics = statistics,
            DailySpending = dailySpending
        };
    }

    private async Task<decimal> ConvertAmountAsync(
        ForecastTransactionRow row,
        string targetCurrency,
        IDictionary<(string From, string To), decimal> rateCache)
    {
        var sourceCurrency = NormalizeCurrency(row.Currency);

        if (string.Equals(
                sourceCurrency,
                targetCurrency,
                StringComparison.OrdinalIgnoreCase))
            return row.Amount;

        if (row.ConvertedAmount.HasValue &&
            !string.IsNullOrWhiteSpace(row.ConvertedCurrency) &&
            string.Equals(
                NormalizeCurrency(row.ConvertedCurrency),
                targetCurrency,
                StringComparison.OrdinalIgnoreCase))
        {
            return row.ConvertedAmount.Value;
        }

        var key = (sourceCurrency, targetCurrency);

        if (!rateCache.TryGetValue(key, out var rate))
        {
            rate = await _currencyService.ConvertAsync(
                1m,
                sourceCurrency,
                targetCurrency);

            if (rate <= 0)
                throw new InvalidOperationException(
                    $"Không lấy được tỷ giá {sourceCurrency}/{targetCurrency}.");

            rateCache[key] = rate;
        }

        return row.Amount * rate;
    }

    private static (ForecastReadinessLevel Level, string Reason)
        ResolveReadiness(int calendarDayCount, int nonZeroDayCount)
    {
        if (calendarDayCount < MinimumHistoryDaysForBaseline ||
            nonZeroDayCount < 5)
        {
            return (
                ForecastReadinessLevel.ColdStart,
                "Dữ liệu còn ít; nên dùng kết quả khảo sát người dùng.");
        }

        if (calendarDayCount < MinimumHistoryDaysForProphet ||
            nonZeroDayCount < MinimumNonZeroDaysForProphet)
        {
            return (
                ForecastReadinessLevel.Baseline,
                "Đủ dữ liệu cho trung bình trượt/seasonal naive nhưng chưa đủ ổn định cho Prophet.");
        }

        return (
            ForecastReadinessLevel.ProphetReady,
            "Có ít nhất 42 ngày lịch sử và 14 ngày phát sinh chi tiêu; có thể thử Prophet và so sánh với baseline.");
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
        foreach (var id in new[] { "Asia/Bangkok", "SE Asia Standard Time" })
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

    private sealed class ForecastTransactionRow
    {
        public DateTime TransactionDate { get; init; }
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
        public decimal? ConvertedAmount { get; init; }
        public string? ConvertedCurrency { get; init; }
        public int? LoanId { get; init; }
        public int? UserCategoryId { get; init; }
        public SpendingPriority? SpendingPriority { get; init; }
        public ForecastTreatment ForecastTreatment { get; init; }
    }
}