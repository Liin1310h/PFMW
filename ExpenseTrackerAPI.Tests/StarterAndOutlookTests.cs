using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class StarterAndOutlookTests(DatabaseFixture fixture)
{
    private async Task SetupAsync(int userId, decimal balance)
    {
        await using var db = fixture.CreateContext();
        await new StarterSetupService(db, new UserCategoryService(db))
            .SetupAsync(userId, new StarterSetupRequest { OpeningBalance = balance });
    }

    [Fact]
    public async Task Starter_CreatesOnce_EvenWhenCalledConcurrently()
    {
        var userId = await fixture.AddUserAsync();

        await Task.WhenAll(SetupAsync(userId, 500_000m), SetupAsync(userId, 500_000m));

        await using var db = fixture.CreateContext();
        var account = await db.Accounts.SingleAsync(x => x.UserId == userId);
        var categories = await db.UserCategories.Where(x => x.UserId == userId).ToListAsync();

        Assert.Equal(500_000m, account.Balance);
        Assert.Contains(categories, x => x.Type == CategoryType.Income);
        Assert.Equal(categories.Count, categories.Select(x => x.NormalizedName).Distinct().Count());
    }

    [Fact]
    public async Task Starter_KeepsExistingData()
    {
        var userId = await fixture.AddUserAsync();
        var accountId = await fixture.AddAccountAsync(userId, 1m);
        await fixture.AddCategoryAsync(userId, "Riêng");

        await SetupAsync(userId, 500_000m);

        await using var db = fixture.CreateContext();
        Assert.Equal(accountId, (await db.Accounts.SingleAsync(x => x.UserId == userId)).Id);
        Assert.Equal("Riêng", (await db.UserCategories.SingleAsync(x => x.UserId == userId)).Name);
        Assert.Equal(1m, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task Starter_UsesEnglishNames()
    {
        var userId = await fixture.AddUserAsync();

        await using var db = fixture.CreateContext();
        await new StarterSetupService(db, new UserCategoryService(db))
            .SetupAsync(userId, new StarterSetupRequest { Language = "en" });

        Assert.Equal("Cash", (await db.Accounts.SingleAsync(x => x.UserId == userId)).Name);
        Assert.True(await db.UserCategories.AnyAsync(x => x.UserId == userId && x.Name == "Food"));
    }

    [Fact]
    public async Task Starter_RejectsNegativeBalance()
    {
        var userId = await fixture.AddUserAsync();
        await Assert.ThrowsAsync<ArgumentException>(() => SetupAsync(userId, -1m));
    }

    [Fact]
    public async Task MonthOutlook_AddsPlanned_AndIgnoresOneOffInDailyAverage()
    {
        var userId = await fixture.AddUserAsync();
        var food = await fixture.AddCategoryAsync(userId, "Ăn uống");
        var rent = await fixture.AddCategoryAsync(
            userId, "Tiền nhà", priority: SpendingPriority.Mandatory);

        var today = VietnamTime.Today;
        var daysInMonth = DateTime.DaysInMonth(today.Year, today.Month);

        await using var db = fixture.CreateContext();
        db.Transactions.AddRange(
            Spend(food, 100_000m * today.Day),
            Spend(rent, 2_000_000m),
            Spend(food, 700_000m, ForecastTreatment.Exceptional));
        await db.SaveChangesAsync();

        var outlook = await new AnalyticsService(
                db, new FakeCurrencyService(), new FixedPlanned(300_000m))
            .GetMonthOutlookAsync(userId, "VND");

        var spent = 100_000m * today.Day + 2_700_000m;
        var remainingDays = daysInMonth - today.Day;
        var planned = remainingDays > 0 ? 300_000m : 0m;

        Assert.Equal(spent, outlook.SpentAmount);
        Assert.Equal(100_000m * remainingDays, outlook.VariableAmount);
        Assert.Equal(planned, outlook.PlannedAmount);
        Assert.Equal(spent + 100_000m * remainingDays + planned, outlook.EstimatedTotal);

        Transaction Spend(
            int categoryId, decimal amount,
            ForecastTreatment treatment = ForecastTreatment.Normal) => new()
        {
            UserId = userId,
            Type = TransactionType.Expense,
            Amount = amount,
            Currency = "VND",
            UserCategoryId = categoryId,
            ForecastTreatment = treatment,
            TransactionDate = VietnamTime.StartOfDayUtc(today)
        };
    }

    [Fact]
    public async Task CategoryChart_UsesGivenPeriod()
    {
        var userId = await fixture.AddUserAsync();
        var food = await fixture.AddCategoryAsync(userId, "Ăn uống");

        await using var db = fixture.CreateContext();
        db.Transactions.AddRange(new[] { 31, 1, 30 }.Select((day, i) => new Transaction
        {
            UserId = userId,
            Type = TransactionType.Expense,
            Amount = i == 0 ? 5m : 10m,
            Currency = "VND",
            UserCategoryId = food,
            TransactionDate = VietnamTime.StartOfDayUtc(new DateOnly(2026, i == 0 ? 5 : 6, day))
        }));
        await db.SaveChangesAsync();

        var chart = await new AnalyticsService(db, new FakeCurrencyService(), new NoPlannedExpenses())
            .GetCategoryChartAsync(
                userId,
                VietnamTime.StartOfDayUtc(new DateOnly(2026, 6, 1)),
                VietnamTime.StartOfDayUtc(new DateOnly(2026, 7, 1)).AddTicks(-1),
                "VND");

        Assert.Equal(20m, Assert.Single(chart.Values));
    }

    private sealed class FixedPlanned(decimal amount) : IPlannedExpenseProvider
    {
        public Task<IReadOnlyList<KnownPlannedExpenseDto>> GetKnownPlannedExpensesAsync(
            int userId, DateOnly fromDate, DateOnly toDate, string targetCurrency,
            CancellationToken cancellationToken = default)
            => Task.FromResult<IReadOnlyList<KnownPlannedExpenseDto>>(
                [new KnownPlannedExpenseDto { Date = fromDate, Amount = amount }]);
    }
}
