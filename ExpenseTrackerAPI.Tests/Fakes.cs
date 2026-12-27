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

    /// <summary>Request dự báo số dư gần nhất, để test kiểm tra dữ liệu gửi đi.</summary>
    public MlBalanceForecastRequestDto? LastBalanceRequest { get; private set; }

    /// <summary>
    /// Số dư mỗi ngày = số dư hiện tại + các khoản đã biết - amountPerDay mỗi ngày,
    /// khoảng có độ rộng 0.
    /// </summary>
    public Task<MlBalanceForecastResponseDto> BalanceForecastAsync(
        MlBalanceForecastRequestDto request,
        CancellationToken cancellationToken = default)
    {
        LastBalanceRequest = request;

        var balance = request.CurrentBalance;
        var points = new List<MlBalancePointDto>();

        for (var i = 1; i <= request.HorizonDays; i++)
        {
            var date = request.AsOfDate.AddDays(i);
            balance += request.ScheduledFlows
                .Where(x => x.Date == date)
                .Sum(x => x.Amount) - amountPerDay;

            points.Add(new MlBalancePointDto
            {
                Date = date,
                Lower = balance,
                Median = balance,
                Upper = balance,
                ProbabilityNegative = balance < 0m ? 1m : 0m
            });
        }

        var outcome = Outcome(request, points);

        return Task.FromResult(new MlBalanceForecastResponseDto
        {
            UserId = request.UserId,
            Currency = request.Currency,
            GeneratedAt = DateTime.UtcNow,
            Method = "weekly_bootstrap",
            Reliability = "high",
            Confidence = request.Confidence,
            Points = outcome.Points,
            Target = outcome.Target,
            LowestBalance = outcome.LowestBalance,
            ProbabilityEverNegative = outcome.ProbabilityEverNegative
        });
    }

    public MlBalanceScenarioRequestDto? LastScenarioRequest { get; private set; }

    /// <summary>Không có món mua như BalanceForecastAsync, có món mua thì trừ thêm.</summary>
    public async Task<MlBalanceScenarioResponseDto> BalanceScenarioAsync(
        MlBalanceScenarioRequestDto request,
        CancellationToken cancellationToken = default)
    {
        LastScenarioRequest = request;
        var baseline = await BalanceForecastAsync(request, cancellationToken);

        var paid = 0m;
        var points = baseline.Points
            .Select(point =>
            {
                paid += request.ScenarioFlows
                    .Where(x => x.Date == point.Date)
                    .Sum(x => x.Amount);
                var balance = point.Median + paid;
                return new MlBalancePointDto
                {
                    Date = point.Date,
                    Lower = balance,
                    Median = balance,
                    Upper = balance,
                    ProbabilityNegative = balance < 0m ? 1m : 0m
                };
            })
            .ToList();

        return new MlBalanceScenarioResponseDto
        {
            UserId = request.UserId,
            Currency = request.Currency,
            Method = baseline.Method,
            Reliability = baseline.Reliability,
            Confidence = request.Confidence,
            Baseline = Outcome(request, baseline.Points),
            WithScenario = Outcome(request, points)
        };
    }

    private static MlBalanceOutcomeDto Outcome(
        MlBalanceForecastRequestDto request,
        List<MlBalancePointDto> points)
    {
        var target = request.TargetDate is { } targetDate
            ? points.Single(x => x.Date == targetDate)
            : points[^1];
        var lowest = points.Min(x => x.Median);

        return new MlBalanceOutcomeDto
        {
            Points = points,
            Target = target,
            LowestBalance = new MlBalanceRangeDto
            {
                Lower = lowest,
                Median = lowest,
                Upper = lowest
            },
            ProbabilityEverNegative = lowest < 0m ? 1m : 0m
        };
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
