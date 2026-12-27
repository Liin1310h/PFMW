using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.Options;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using Microsoft.Extensions.Options;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class BalanceForecastTests(DatabaseFixture fixture)
{
    private const decimal SpendPerDay = 100_000m;

    private async Task<(BalanceForecastDto Result, FakeMlForecastClient Ml)> ForecastAsync(
        int userId,
        IPlannedExpenseProvider? planned = null,
        BalanceForecastQuery? query = null)
    {
        await using var db = fixture.CreateContext();
        var currency = new FakeCurrencyService();
        var ml = new FakeMlForecastClient(VietnamTime.Today.AddDays(1), SpendPerDay);

        var service = new ForecastAnalysisService(
            db,
            new ForecastDataService(db, currency),
            ml,
            new ForecastRecommendationEngine(),
            planned ?? new NoPlannedExpenses(),
            currency,
            Options.Create(new ForecastCategoryShareOptions()));

        var result = await service.GetBalanceForecastAsync(
            userId,
            query ?? new BalanceForecastQuery());

        return (result, ml);
    }

    [Fact]
    public async Task NoAccount_ReturnsWithoutCallingAiServer()
    {
        var userId = await fixture.AddUserAsync();

        var (result, ml) = await ForecastAsync(userId);

        Assert.False(result.HasAccounts);
        Assert.Empty(result.Points);
        Assert.Null(ml.LastBalanceRequest);
    }

    [Fact]
    public async Task SendsBalanceAndKnownFlows_AndMapsTheResult()
    {
        var userId = await fixture.AddUserAsync();
        await fixture.AddAccountAsync(userId, 2_000_000m);
        await fixture.AddAccountAsync(userId, 10m, "USD");

        var today = VietnamTime.Today;
        var rentDay = today.AddDays(3);
        var planned = new FixedPlannedExpenses(new KnownPlannedExpenseDto
        {
            RecurringTransactionId = 1,
            Name = "Tiền nhà",
            Date = rentDay,
            Amount = 1_500_000m,
            Currency = "VND"
        });

        var (result, ml) = await ForecastAsync(userId, planned);

        var request = Assert.IsType<MlBalanceForecastRequestDto>(
            ml.LastBalanceRequest);
        // 2 triệu + 10 USD (25.000 VND/USD).
        Assert.Equal(2_250_000m, request.CurrentBalance);
        Assert.Equal(today, request.AsOfDate);
        Assert.Equal(30, request.HorizonDays);
        Assert.NotEmpty(request.DailySpending);
        var rent = Assert.Single(request.ScheduledFlows);
        Assert.Equal(-1_500_000m, rent.Amount);
        Assert.Equal("recurring", rent.Kind);

        Assert.True(result.HasAccounts);
        Assert.Equal(30, result.Points.Count);
        Assert.Equal(today.AddDays(1), result.Points[0].Date);
        Assert.Equal(today.AddDays(30), result.Target!.Date);
        // Hằng ngày trừ 100k, ngày trả tiền nhà trừ thêm 1,5 triệu.
        Assert.Equal(
            2_250_000m - 30 * SpendPerDay - 1_500_000m,
            result.Target.Median);
        Assert.Contains(result.ScheduledFlows, x =>
            x.Kind == "recurring" && x.Date == rentDay && !x.IsEstimated);
    }

    [Fact]
    public async Task MonthlySalary_IsAddedAsEstimatedIncome()
    {
        var userId = await fixture.AddUserAsync();
        var accountId = await fixture.AddAccountAsync(userId, 1_000_000m);

        await using (var db = fixture.CreateContext())
        {
            var salary = new UserCategory
            {
                UserId = userId,
                Name = "Lương",
                NormalizedName = "lương",
                Type = CategoryType.Income
            };
            db.UserCategories.Add(salary);
            await db.SaveChangesAsync();

            var thisMonth = new DateOnly(VietnamTime.Today.Year, VietnamTime.Today.Month, 1);
            for (var back = 1; back <= 3; back++)
            {
                db.Transactions.Add(new Transaction
                {
                    UserId = userId,
                    Type = TransactionType.Income,
                    Amount = 8_000_000m,
                    Currency = "VND",
                    UserCategoryId = salary.Id,
                    ToAccountId = accountId,
                    TransactionDate = VietnamTime.StartOfDayUtc(
                        thisMonth.AddMonths(-back).AddDays(4))
                });
            }

            await db.SaveChangesAsync();
        }

        // 45 ngày luôn chứa ít nhất một ngày 5 sau hôm nay.
        var (result, ml) = await ForecastAsync(
            userId,
            query: new BalanceForecastQuery { HorizonDays = 45 });

        var incomes = result.ScheduledFlows.Where(x => x.Kind == "income").ToList();
        Assert.NotEmpty(incomes);
        Assert.All(incomes, x =>
        {
            Assert.Equal(8_000_000m, x.Amount);
            Assert.Equal(5, x.Date.Day);
            Assert.True(x.IsEstimated);
        });
        Assert.Equal(
            incomes.Count,
            ml.LastBalanceRequest!.ScheduledFlows.Count(x => x.Amount > 0m));
    }

    [Fact]
    public async Task TargetDateOutsideHorizon_IsRejected()
    {
        var userId = await fixture.AddUserAsync();
        await fixture.AddAccountAsync(userId, 1_000_000m);

        await Assert.ThrowsAsync<ArgumentException>(() => ForecastAsync(
            userId,
            query: new BalanceForecastQuery
            {
                TargetDate = VietnamTime.Today.AddDays(31)
            }));
    }

    private async Task<(PurchaseScenarioDto Result, FakeMlForecastClient Ml)> ScenarioAsync(
        int userId,
        PurchaseScenarioRequest request)
    {
        await using var db = fixture.CreateContext();
        var currency = new FakeCurrencyService();
        var ml = new FakeMlForecastClient(VietnamTime.Today.AddDays(1), SpendPerDay);

        var service = new ForecastAnalysisService(
            db,
            new ForecastDataService(db, currency),
            ml,
            new ForecastRecommendationEngine(),
            new NoPlannedExpenses(),
            currency,
            Options.Create(new ForecastCategoryShareOptions()));

        return (await service.GetPurchaseScenarioAsync(userId, request), ml);
    }

    [Fact]
    public async Task Installment_SendsPaymentsInsideHorizon_AndComparesBalances()
    {
        var userId = await fixture.AddUserAsync();
        await fixture.AddAccountAsync(userId, 20_000_000m);

        var (result, ml) = await ScenarioAsync(userId, new PurchaseScenarioRequest
        {
            Name = "Điện thoại",
            Price = 15_000_000m,
            DownPayment = 3_000_000m,
            Months = 12,
            HorizonDays = 90
        });

        // Trả trước ngày mai, rồi các kỳ 1 triệu mỗi tháng; trong 90 ngày có 2 hoặc 3 kỳ.
        var flows = ml.LastScenarioRequest!.ScenarioFlows;
        Assert.Equal(-3_000_000m, flows[0].Amount);
        Assert.Equal(VietnamTime.Today.AddDays(1), flows[0].Date);
        Assert.All(flows.Skip(1), x => Assert.Equal(-1_000_000m, x.Amount));
        Assert.Equal(13 - flows.Count, result.PaymentsAfterHorizon);

        Assert.Equal(1_000_000m, result.Plan.MonthlyPayment);
        var paidInHorizon = -flows.Sum(x => x.Amount);
        Assert.Equal(
            result.Baseline!.Target!.Median - paidInHorizon,
            result.WithPurchase!.Target!.Median);
    }

    [Fact]
    public async Task PurchaseDateOutsideHorizon_IsRejected()
    {
        var userId = await fixture.AddUserAsync();
        await fixture.AddAccountAsync(userId, 1_000_000m);

        await Assert.ThrowsAsync<ArgumentException>(() => ScenarioAsync(userId, new PurchaseScenarioRequest
        {
            Price = 1_000_000m,
            Months = 0,
            HorizonDays = 30,
            PurchaseDate = VietnamTime.Today.AddDays(31)
        }));
    }

    private sealed class FixedPlannedExpenses(params KnownPlannedExpenseDto[] items)
        : IPlannedExpenseProvider
    {
        public Task<IReadOnlyList<KnownPlannedExpenseDto>> GetKnownPlannedExpensesAsync(
            int userId,
            DateOnly fromDate,
            DateOnly toDate,
            string targetCurrency,
            CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<KnownPlannedExpenseDto>>(
                items.Where(x => x.Date >= fromDate && x.Date <= toDate).ToList());
    }
}
