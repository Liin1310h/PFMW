using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.User;

namespace ExpenseTrackerAPI.Tests;

/// <summary>Tỷ giá cố định: 1 USD = 25.000 VND.</summary>
public sealed class FakeCurrencyService : ICurrencyService
{
    private const decimal VndPerUsd = 25_000m;

    public async Task<decimal> ConvertAsync(decimal amount, string from, string to)
        => amount * await GetRateAsync(from, to);

    public Task<decimal> GetRateAsync(string fromCurrency, string toCurrency)
        => Task.FromResult((fromCurrency, toCurrency) switch
        {
            ("USD", "VND") => VndPerUsd,
            ("VND", "USD") => 1m / VndPerUsd,
            _ when fromCurrency == toCurrency => 1m,
            _ => throw new NotSupportedException($"{fromCurrency}->{toCurrency}")
        });

    public Task<Dictionary<string, decimal>> GetRatesAsync(string baseCurrency)
        => Task.FromResult(new Dictionary<string, decimal> { [baseCurrency] = 1m });
}

public sealed class NoOpBudgetService : IBudgetService
{
    public Task<List<BudgetResponseDto>> GetBudgets(string month, int userId)
        => throw new NotSupportedException();

    public Task UpsertBudget(CreateBudgetDto dto, int userId)
        => throw new NotSupportedException();

    public Task EnsureMonthlyBudgetsAsync(int userId, DateOnly periodStart)
        => Task.CompletedTask;

    public Task DeleteBudget(int id, int userId)
        => throw new NotSupportedException();

    public Task CheckBudgetAlertAsync(int userId, int? categoryId, DateTime transactionDate)
        => Task.CompletedTask;
}

/// <summary>Trả dự báo bằng nhau cho mỗi ngày, bắt đầu từ ngày cố định.</summary>
public sealed class FakeMlForecastClient(DateOnly start, decimal amountPerDay)
    : IMlForecastClient
{
    public Task<MlForecastResponseDto> ForecastAsync(
        MlForecastRequestDto request,
        CancellationToken cancellationToken = default)
    {
        var total = amountPerDay * request.ForecastDays;

        return Task.FromResult(new MlForecastResponseDto
        {
            UserId = request.UserId,
            Currency = request.Currency,
            GeneratedAt = DateTime.UtcNow,
            ModelUsed = "baseline",
            Forecasts = Enumerable.Range(0, request.ForecastDays)
                .Select(i => new MlForecastPointDto
                {
                    Date = start.AddDays(i),
                    Amount = amountPerDay,
                    LowerAmount = amountPerDay,
                    UpperAmount = amountPerDay
                })
                .ToList(),
            TotalAmount = total,
            TotalLowerAmount = total,
            TotalUpperAmount = total
        });
    }
}

public sealed class NoPlannedExpenses : IPlannedExpenseProvider
{
    public Task<IReadOnlyList<KnownPlannedExpenseDto>> GetKnownPlannedExpensesAsync(
        int userId,
        DateOnly fromDate,
        DateOnly toDate,
        string targetCurrency,
        CancellationToken cancellationToken = default)
        => Task.FromResult<IReadOnlyList<KnownPlannedExpenseDto>>([]);
}
