using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Infrastructure.Data;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.Services;

public class AnalyticsService : IAnalyticsService
{
    private readonly AppDbContext _context;
    private readonly ICurrencyService _currencyService;
    private readonly IPlannedExpenseProvider _plannedExpenseProvider;

    public AnalyticsService(
        AppDbContext context,
        ICurrencyService currencyService,
        IPlannedExpenseProvider plannedExpenseProvider)
    {
        _context = context;
        _currencyService = currencyService;
        _plannedExpenseProvider = plannedExpenseProvider;
    }

    public async Task<BalanceChartDto> GetChartAsync(
    int userId,
    string range,
    string currency)
{
    var baseCurrency = NormalizeCurrency(currency);
    var timeZone = GetVietnamTimeZone();

    var nowUtc = DateTime.UtcNow;
    var todayLocal = TimeZoneInfo.ConvertTimeFromUtc(
        nowUtc,
        timeZone).Date;

    var fromLocal = range?.Trim().ToLowerInvariant() switch
    {
        "day" => todayLocal,
        "week" => todayLocal.AddDays(-6),

        // Tháng hiện tại, không phải 30 ngày gần nhất.
        "month" => new DateTime(
            todayLocal.Year,
            todayLocal.Month,
            1),

        _ => todayLocal.AddDays(-6)
    };

    var fromUtc = TimeZoneInfo.ConvertTimeToUtc(
        DateTime.SpecifyKind(
            fromLocal,
            DateTimeKind.Unspecified),
        timeZone);

    var accounts = await _context.Accounts
        .AsNoTracking()
        .Where(a => a.UserId == userId)
        .Select(a => new
        {
            a.Balance,
            a.Currency
        })
        .ToListAsync();

    var transactions = await _context.Transactions
        .AsNoTracking()
        .Where(t =>
            t.UserId == userId &&
            t.TransactionDate >= fromUtc)
        .Select(t => new
        {
            t.Type,
            t.Amount,
            t.Currency,
            t.ConvertedAmount,
            t.ConvertedCurrency,
            t.TransactionDate
        })
        .ToListAsync();

    var rawRates = await _currencyService
        .GetRatesAsync(baseCurrency);

    var rates = rawRates.ToDictionary(
        x => x.Key.ToUpperInvariant(),
        x => x.Value);

    decimal currentBalance = 0;

    foreach (var account in accounts)
    {
        currentBalance += ConvertAmount(
            account.Balance,
            account.Currency,
            baseCurrency,
            rates);
    }

    var transactionEffects = transactions
        .Select(t => new
        {
            Date = GetLocalDate(
                t.TransactionDate,
                timeZone),

            Effect = GetTransactionEffect(
                t.Type,
                t.Amount,
                t.Currency,
                t.ConvertedAmount,
                t.ConvertedCurrency,
                baseCurrency,
                rates)
        })
        .ToList();

    /*
     * Số dư đầu ngày bắt đầu:
     *
     * Số dư hiện tại
     * - toàn bộ biến động từ ngày bắt đầu đến hiện tại.
     */
    var balanceBeforeRange =
        currentBalance -
        transactionEffects.Sum(x => x.Effect);

    var effectsByDate = transactionEffects
        .GroupBy(x => x.Date)
        .ToDictionary(
            group => group.Key,
            group => group.Sum(x => x.Effect));

    var result = new BalanceChartDto
    {
        Currency = baseCurrency
    };

    var runningBalance = balanceBeforeRange;

    for (
        var date = fromLocal.Date;
        date <= todayLocal.Date;
        date = date.AddDays(1))
    {
        var dateOnly = DateOnly.FromDateTime(date);

        if (effectsByDate.TryGetValue(
                dateOnly,
                out var dailyEffect))
        {
            runningBalance += dailyEffect;
        }

        result.Labels.Add(
            date.ToString("yyyy-MM-dd"));

        result.Balances.Add(
            Math.Round(runningBalance, 2));
    }

    return result;
}

    public Task<CategoryChartDto> GetCategoryChartAsync(int userId, string range, string currency)
    {
        var today = VietnamTime.Today;

        var fromDay = range switch
        {
            "day" => today,
            "week" => today.AddDays(-6),
            // Tháng hiện tại, khớp với tổng chi tháng và ngân sách.
            "month" => new DateOnly(today.Year, today.Month, 1),
            _ => today.AddDays(-6)
        };

        return GetCategoryChartAsync(
            userId,
            VietnamTime.StartOfDayUtc(fromDay),
            DateTime.UtcNow,
            currency);
    }

    public async Task<CategoryChartDto> GetCategoryChartAsync(int userId, DateTime fromDate, DateTime toDate, string currency)
    {
        var baseCurrency = currency;

        var data = await _context.Transactions
            .Where(t => t.UserId == userId
                     && t.TransactionDate >= fromDate
                     && t.TransactionDate <= toDate
                     && t.Type == TransactionType.Expense)
            .Include(t => t.UserCategory)
            .Select(t => new
            {
                CategoryName = t.UserCategory != null ? t.UserCategory.Name : "Khác",
                t.Currency,
                t.Amount
            })
            .ToListAsync();

        var grouped = data
            .GroupBy(x => x.CategoryName);

        var result = new CategoryChartDto();
        var rates = await _currencyService.GetRatesAsync(baseCurrency);
        foreach (var group in grouped)
        {
            decimal total = 0;

            foreach (var item in group)
            {
                decimal amount;

                if (item.Currency == baseCurrency)
                {
                    amount = item.Amount;
                }
                else
                {
                    if (!rates.ContainsKey(item.Currency))
                    {
                        throw new Exception($"Không tìm thấy tỷ giá cho {item.Currency}");
                    }

                    amount = item.Amount / rates[item.Currency];
                }
                total += amount;
            }

            result.Labels.Add(group.Key);
            result.Values.Add(total);
        }

        return result;
    }

    /// <summary>
    /// Hàm lấy tổng expense, income theo ngày
    /// </summary>
    /// <param name="userId"></param>
    /// <param name="fromDate"></param>
    /// <param name="toDate"></param>
    /// <param name="currency"></param>
    /// <returns></returns>
    public async Task<TransactionChartDto> GetDailySummaryAsync(int userId, DateTime fromDate, DateTime toDate, string currency)
    {
        var baseCurrency = currency;
        var data = await _context.Transactions.Where(t => t.UserId == userId && t.TransactionDate >= fromDate && t.TransactionDate <= toDate).Select(t => new
        {
            t.TransactionDate,
            t.Type,
            t.Currency,
            t.Amount
        }).ToListAsync();

        var grouped = data
            .GroupBy(x => VietnamTime.ToDate(x.TransactionDate))
            .OrderBy(g => g.Key);

        var rates = await _currencyService.GetRatesAsync(baseCurrency);
        var result = new TransactionChartDto();

        foreach (var g in grouped)
        {
            result.Labels.Add(g.Key.ToString("yyyy-MM-dd"));

            decimal income = 0;
            decimal expense = 0;

            foreach (var item in g)
            {
                if (string.IsNullOrEmpty(item.Currency) || !rates.ContainsKey(item.Currency))
                    continue;

                var amount = item.Currency == baseCurrency
                    ? item.Amount
                    : item.Amount / rates[item.Currency];

                if (item.Type == TransactionType.Income)
                    income += amount;
                else if (item.Type == TransactionType.Expense)
                    expense += amount;
            }

            result.Incomes.Add(income);
            result.Expenses.Add(expense);
        }

        return result;
    }

    /// <summary>
    /// Ước tính tổng chi tháng này = đã chi + chi thường ngày cho các ngày còn lại
    /// + khoản định kỳ và kỳ trả nợ còn đến hạn trong tháng.
    /// </summary>
    public async Task<MonthOutlookDto> GetMonthOutlookAsync(int userId, string currency)
    {
        var target = NormalizeCurrency(currency);
        var today = VietnamTime.Today;
        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var monthEnd = monthStart.AddMonths(1).AddDays(-1);
        var fromUtc = VietnamTime.StartOfDayUtc(monthStart);
        var toUtcExclusive = VietnamTime.StartOfDayUtc(today.AddDays(1));

        var expenses = await _context.Transactions
            .AsNoTracking()
            .Where(t =>
                t.UserId == userId &&
                t.Type == TransactionType.Expense &&
                t.TransactionDate >= fromUtc &&
                t.TransactionDate < toUtcExclusive)
            .Select(t => new
            {
                t.Amount,
                t.Currency,
                // Trả nợ, tiền nhà, khoản bất thường không lặp lại mỗi ngày.
                IsVariable =
                    t.LoanId == null &&
                    t.ForecastTreatment == ForecastTreatment.Normal &&
                    (t.UserCategory == null ||
                     t.UserCategory.SpendingPriority != SpendingPriority.Mandatory)
            })
            .ToListAsync();

        var rates = await _currencyService.GetRatesAsync(target);
        decimal spent = 0m, variable = 0m;

        foreach (var item in expenses)
        {
            var amount = ConvertAmount(item.Amount, item.Currency, target, rates);
            spent += amount;
            if (item.IsVariable) variable += amount;
        }

        // Kỳ nợ chưa trả thì biết chắc, kể cả đến hạn hôm nay. Khoản định kỳ hôm nay
        // có thể đã được ghi thành giao dịch nên chỉ tính từ ngày mai.
        var planned = (await LoanPlannedExpenses.GetAsync(
            _context, _currencyService, userId, today, monthEnd, target)).Sum(x => x.Amount);

        if (today < monthEnd)
        {
            planned += (await _plannedExpenseProvider.GetKnownPlannedExpensesAsync(
                userId, today.AddDays(1), monthEnd, target)).Sum(x => x.Amount);
        }

        var remainingVariable = variable / today.Day * (monthEnd.Day - today.Day);

        return new MonthOutlookDto
        {
            Currency = target,
            SpentAmount = Math.Round(spent, 2),
            VariableAmount = Math.Round(remainingVariable, 2),
            PlannedAmount = Math.Round(planned, 2),
            EstimatedTotal = Math.Round(spent + remainingVariable + planned, 2)
        };
    }

    private static decimal GetTransactionEffect(
    TransactionType type,
    decimal amount,
    string transactionCurrency,
    decimal? convertedAmount,
    string? convertedCurrency,
    string baseCurrency,
    IReadOnlyDictionary<string, decimal> rates)
{
    var appliedAmount = GetAppliedAmount(
        amount,
        transactionCurrency,
        convertedAmount,
        convertedCurrency,
        baseCurrency,
        rates);

    return type switch
    {
        TransactionType.Income => appliedAmount,
        TransactionType.Borrow => appliedAmount,

        TransactionType.Expense => -appliedAmount,
        TransactionType.Lend => -appliedAmount,

        /*
         * Chuyển tiền nội bộ không làm thay đổi tổng tài sản
         * khi tổng hợp toàn bộ Account.
         */
        TransactionType.Transfer => 0,

        _ => 0
    };
}

private static decimal GetAppliedAmount(
    decimal amount,
    string transactionCurrency,
    decimal? convertedAmount,
    string? convertedCurrency,
    string baseCurrency,
    IReadOnlyDictionary<string, decimal> rates)
{
    /*
     * Nếu ConvertedAmount tồn tại thì đó là số tiền
     * thực tế đã áp dụng vào Account.
     */
    if (convertedAmount.HasValue &&
        !string.IsNullOrWhiteSpace(convertedCurrency))
    {
        return ConvertAmount(
            convertedAmount.Value,
            convertedCurrency,
            baseCurrency,
            rates);
    }

    return ConvertAmount(
        amount,
        transactionCurrency,
        baseCurrency,
        rates);
}

private static decimal ConvertAmount(
    decimal amount,
    string fromCurrency,
    string baseCurrency,
    IReadOnlyDictionary<string, decimal> rates)
{
    var from = NormalizeCurrency(fromCurrency);
    var target = NormalizeCurrency(baseCurrency);

    if (string.Equals(
            from,
            target,
            StringComparison.OrdinalIgnoreCase))
    {
        return amount;
    }

    if (!rates.TryGetValue(from, out var rate) ||
        rate <= 0)
    {
        throw new InvalidOperationException(
            $"Không tìm thấy tỷ giá hợp lệ cho {from}.");
    }

    // Giữ theo quy ước GetRatesAsync hiện tại của hệ thống.
    return amount / rate;
}

private static string NormalizeCurrency(string? currency)
{
    return string.IsNullOrWhiteSpace(currency)
        ? "VND"
        : currency.Trim().ToUpperInvariant();
}

private static DateOnly GetLocalDate(
    DateTime transactionDate,
    TimeZoneInfo timeZone)
{
    var utcDate = transactionDate.Kind switch
    {
        DateTimeKind.Utc => transactionDate,

        DateTimeKind.Local =>
            transactionDate.ToUniversalTime(),

        _ => DateTime.SpecifyKind(
            transactionDate,
            DateTimeKind.Utc)
    };

    var localDate = TimeZoneInfo.ConvertTimeFromUtc(
        utcDate,
        timeZone);

    return DateOnly.FromDateTime(localDate);
}
private static TimeZoneInfo GetVietnamTimeZone()
{
    try
    {
        return TimeZoneInfo.FindSystemTimeZoneById(
            "Asia/Ho_Chi_Minh");
    }
    catch
    {
        return TimeZoneInfo.FindSystemTimeZoneById(
            "SE Asia Standard Time");
    }
}
}