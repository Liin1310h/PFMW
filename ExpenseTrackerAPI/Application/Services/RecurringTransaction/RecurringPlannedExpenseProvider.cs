using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class RecurringPlannedExpenseProvider
    : IPlannedExpenseProvider
{
    private readonly AppDbContext _context;
    private readonly ICurrencyService _currencyService;

    public RecurringPlannedExpenseProvider(
        AppDbContext context,
        ICurrencyService currencyService)
    {
        _context = context;
        _currencyService = currencyService;
    }

    public async Task<IReadOnlyList<KnownPlannedExpenseDto>>
        GetKnownPlannedExpensesAsync(
            int userId,
            DateOnly fromDate,
            DateOnly toDate,
            string targetCurrency,
            CancellationToken cancellationToken = default)
    {
        if (fromDate > toDate)
        {
            throw new ArgumentException(
                "Khoảng ngày dự báo không hợp lệ.");
        }

        targetCurrency = NormalizeCurrency(targetCurrency);

        var rows = await _context.RecurringTransactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.IsActive &&
                x.StartDate <= toDate &&
                (!x.EndDate.HasValue ||
                 x.EndDate.Value >= fromDate))
            .Select(x => new RecurringPlanRow
            {
                Id = x.Id,
                Name = x.Name,
                Amount = x.Amount,
                Currency = x.Currency,
                Frequency = x.Frequency,
                Interval = x.Interval,
                StartDate = x.StartDate,
                NextOccurrenceDate = x.NextOccurrenceDate,
                EndDate = x.EndDate,
                AccountId = x.AccountId,
                AccountName = x.Account.Name,
                CategoryId = x.UserCategoryId,
                CategoryName = x.UserCategory.Name
            })
            .ToListAsync(cancellationToken);

        var rateCache =
            new Dictionary<(string From, string To), decimal>();

        var result = new List<KnownPlannedExpenseDto>();

        foreach (var row in rows)
        {
            var convertedAmount =
                await ConvertAmountAsync(
                    row.Amount,
                    row.Currency,
                    targetCurrency,
                    rateCache);

            foreach (var occurrence in
                     RecurrenceCalculator.ExpandOccurrences(
                         row.StartDate,
                         row.NextOccurrenceDate,
                         row.EndDate,
                         fromDate,
                         toDate,
                         row.Frequency,
                         row.Interval))
            {
                result.Add(new KnownPlannedExpenseDto
                {
                    RecurringTransactionId = row.Id,
                    Name = row.Name,
                    Date = occurrence,
                    Amount = convertedAmount,
                    Currency = targetCurrency,
                    CategoryId = row.CategoryId,
                    CategoryName = row.CategoryName,
                    AccountId = row.AccountId,
                    AccountName = row.AccountName
                });
            }
        }

        return result
            .OrderBy(x => x.Date)
            .ThenBy(x => x.Name)
            .ToList();
    }

    private async Task<decimal> ConvertAmountAsync(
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
            {
                throw new InvalidOperationException(
                    $"Không lấy được tỷ giá {source}/{target}.");
            }

            rateCache[key] = rate;
        }

        return amount * rate;
    }

    private static string NormalizeCurrency(string currency)
    {
        if (string.IsNullOrWhiteSpace(currency))
            return "VND";

        return currency.Trim().ToUpperInvariant();
    }

    private sealed class RecurringPlanRow
    {
        public int Id { get; init; }
        public string Name { get; init; } = string.Empty;
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
        public RecurringFrequency Frequency { get; init; }
        public int Interval { get; init; }
        public DateOnly StartDate { get; init; }
        public DateOnly NextOccurrenceDate { get; init; }
        public DateOnly? EndDate { get; init; }
        public int AccountId { get; init; }
        public string AccountName { get; init; } = string.Empty;
        public int CategoryId { get; init; }
        public string CategoryName { get; init; } = string.Empty;
    }
}
