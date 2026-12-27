using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Options;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using Microsoft.Extensions.Options;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class ForecastAnalysisServiceTests(DatabaseFixture fixture)
{
    private static readonly DateOnly ForecastStart = new(2026, 6, 16);

    private async Task<ForecastOverviewDto> ForecastAsync(int userId, decimal amountPerDay, int days = 1)
    {
        await using var db = fixture.CreateContext();
        var currency = new FakeCurrencyService();

        var service = new ForecastAnalysisService(
            db,
            new ForecastDataService(db, currency),
            new FakeMlForecastClient(ForecastStart, amountPerDay),
            new ForecastRecommendationEngine(),
            new NoPlannedExpenses(),
            currency,
            Options.Create(new ForecastCategoryShareOptions()));

        return await service.GetForecastOverviewAsync(
            userId, new ForecastAnalysisQuery { ForecastDays = days });
    }

    /// <summary>
    /// Nhánh "Ăn uống" có hai con đã chi 600k và 400k trong tháng 6.
    /// </summary>
    private async Task<(int UserId, int Parent, int First, int Second)> SeedBranchAsync()
    {
        var userId = await fixture.AddUserAsync();
        await fixture.AddAccountAsync(userId, 100_000_000m);
        var parent = await fixture.AddCategoryAsync(userId, "Ăn uống");
        var first = await fixture.AddCategoryAsync(userId, "Nhà hàng", parent);
        var second = await fixture.AddCategoryAsync(userId, "Cà phê", parent);

        await using var db = fixture.CreateContext();
        db.Transactions.AddRange(Spend(first, 600_000m), Spend(second, 400_000m));
        await db.SaveChangesAsync();

        return (userId, parent, first, second);

        Transaction Spend(int categoryId, decimal amount) => new()
        {
            UserId = userId,
            Type = TransactionType.Expense,
            Amount = amount,
            Currency = "VND",
            UserCategoryId = categoryId,
            TransactionDate = VietnamTime.StartOfDayUtc(new DateOnly(2026, 6, 10))
        };
    }

    private async Task AddBudgetAsync(int categoryId, decimal amount)
    {
        await using var db = fixture.CreateContext();
        db.Budgets.Add(new Budget
        {
            UserCategoryId = categoryId,
            PeriodStart = new DateOnly(2026, 6, 1),
            Amount = amount
        });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task ParentBudgetOnly_OverrunIsSharedByChildren()
    {
        var (userId, parent, first, second) = await SeedBranchAsync();
        await AddBudgetAsync(parent, 1_500_000m);

        // Đã chi 1 triệu + dự báo 1 triệu = 2 triệu, vượt 500k.
        var overview = await ForecastAsync(userId, 1_000_000m);

        Assert.DoesNotContain(overview.Categories, x => x.CategoryId == parent);
        Assert.Equal(300_000m,
            overview.Categories.Single(x => x.CategoryId == first).ProjectedOverBudgetAmount);
        Assert.Equal(200_000m,
            overview.Categories.Single(x => x.CategoryId == second).ProjectedOverBudgetAmount);
        Assert.Equal(500_000m, overview.RequiredReductionAmount);
    }

    [Fact]
    public async Task ParentAndChildBudgets_AreNotDoubleCounted()
    {
        var (userId, parent, first, second) = await SeedBranchAsync();
        await AddBudgetAsync(parent, 1_500_000m);
        await AddBudgetAsync(first, 1_000_000m);
        await AddBudgetAsync(second, 500_000m);

        var overview = await ForecastAsync(userId, 1_000_000m);

        Assert.Equal(500_000m, overview.RequiredReductionAmount);
    }

    [Fact]
    public async Task DisabledBudget_IsIgnored()
    {
        var (userId, _, first, _) = await SeedBranchAsync();
        await AddBudgetAsync(first, 0m);

        var overview = await ForecastAsync(userId, 1_000_000m);

        Assert.Equal(ForecastRiskLevel.Safe, overview.RiskLevel);
    }

    [Fact]
    public async Task NoAccounts_DoesNotWarnAboutBalance()
    {
        var userId = await fixture.AddUserAsync();

        var overview = await ForecastAsync(userId, 100_000m, days: 7);

        Assert.False(overview.Balance.HasAccounts);
        Assert.Equal(ForecastRiskLevel.Safe, overview.RiskLevel);

        // Có tài khoản nhưng thiếu tiền thì vẫn phải cảnh báo.
        await fixture.AddAccountAsync(userId, 0m);
        overview = await ForecastAsync(userId, 100_000m, days: 7);

        Assert.True(overview.Balance.HasAccounts);
        Assert.Equal(ForecastRiskLevel.Critical, overview.RiskLevel);
    }

    [Fact]
    public async Task BorrowedLoanInstalments_ReduceProjectedBalance()
    {
        var userId = await fixture.AddUserAsync();
        var accountId = await fixture.AddAccountAsync(userId, 10_000_000m);

        await AddLoanAsync(1_000_000m, new DateTime(2026, 5, 20), isLending: false); // Hạn 20/6.
        await AddLoanAsync(2_000_000m, new DateTime(2026, 4, 1), isLending: false);  // Quá hạn từ 1/5.
        await AddLoanAsync(4_000_000m, new DateTime(2026, 7, 1), isLending: false);  // Ngoài khoảng dự báo.
        await AddLoanAsync(500_000m, new DateTime(2026, 5, 20), isLending: true);    // Cho vay.

        var overview = await ForecastAsync(userId, 0m, days: 7);

        Assert.Equal(16_500_000m, overview.Balance.CurrentBalance);
        Assert.Equal(3_000_000m, overview.Balance.KnownPlannedAmount);
        Assert.Equal(13_500_000m, overview.Balance.ProjectedBalance);
        Assert.Equal(
            [(ForecastStart, 2_000_000m), (new DateOnly(2026, 6, 20), 1_000_000m)],
            overview.PlannedExpenses.Select(x => (x.Date, x.Amount)));
        Assert.All(overview.PlannedExpenses, x => Assert.NotNull(x.LoanId));

        async Task AddLoanAsync(decimal principal, DateTime start, bool isLending)
        {
            await using var db = fixture.CreateContext();
            await new LoanService(db, new FakeCurrencyService()).CreateLoanAsync(
                new LoanRequest
                {
                    AccountId = accountId,
                    Currency = "VND",
                    CounterPartyName = "An",
                    PrincipalAmount = principal,
                    IsLending = isLending,
                    Duration = 1,
                    StartDate = start
                },
                userId);
        }
    }
}
