using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace ExpenseTrackerAPI.Tests;

[Collection(DatabaseCollection.Name)]
public sealed class TransactionServiceTests(DatabaseFixture fixture)
{
    private static TransactionService Service(AppDbContext db) => new(
        db,
        new FakeCurrencyService(),
        new NoOpBudgetService(),
        NullLogger<TransactionService>.Instance);

    private async Task<(int UserId, int AccountId, int CategoryId)> SeedAsync(decimal balance)
    {
        var userId = await fixture.AddUserAsync();
        return (
            userId,
            await fixture.AddAccountAsync(userId, balance),
            await fixture.AddCategoryAsync(userId, "Ăn uống"));
    }

    private static TransactionRequest Expense(
        int accountId, int categoryId, decimal amount, DateTime date, string currency = "VND") => new()
    {
        Type = TransactionType.Expense,
        AccountId = accountId,
        UserCategoryId = categoryId,
        Amount = amount,
        Currency = currency,
        TransactionDate = date
    };

    private async Task<Transaction> CreateAsync(TransactionRequest request, int userId)
    {
        await using var db = fixture.CreateContext();
        return await Service(db).CreateTransactionAsync(request, userId);
    }

    private async Task<Transaction> LoadAsync(int id)
    {
        await using var db = fixture.CreateContext();
        return await db.Transactions.SingleAsync(x => x.Id == id);
    }

    [Fact]
    public async Task CreateUpdateDelete_KeepBalanceAndSnapshotsInSync()
    {
        var (userId, accountId, categoryId) = await SeedAsync(1_000_000m);
        var later = await CreateAsync(
            Expense(accountId, categoryId, 100_000m, new DateTime(2026, 6, 10)), userId);
        var earlier = await CreateAsync(
            Expense(accountId, categoryId, 200_000m, new DateTime(2026, 6, 5)), userId);

        Assert.Equal(700_000m, await fixture.GetBalanceAsync(accountId));
        Assert.Equal(1_000_000m, (await LoadAsync(earlier.Id)).BalanceBefore);
        Assert.Equal(800_000m, (await LoadAsync(later.Id)).BalanceBefore);

        await using (var db = fixture.CreateContext())
        {
            await Service(db).UpdateTransactionAsync(earlier.Id,
                Expense(accountId, categoryId, 300_000m, new DateTime(2026, 6, 5)), userId);
        }

        Assert.Equal(600_000m, await fixture.GetBalanceAsync(accountId));
        Assert.Equal(700_000m, (await LoadAsync(later.Id)).BalanceBefore);

        await using (var db = fixture.CreateContext())
        {
            await Service(db).DeleteTransactionAsync(earlier.Id, userId);
        }

        Assert.Equal(900_000m, await fixture.GetBalanceAsync(accountId));
        Assert.Equal(1_000_000m, (await LoadAsync(later.Id)).BalanceBefore);
    }

    [Fact]
    public async Task ForeignCurrencyExpense_StoresAppliedAmount()
    {
        var (userId, accountId, categoryId) = await SeedAsync(1_000_000m);

        var created = await CreateAsync(
            Expense(accountId, categoryId, 10m, new DateTime(2026, 6, 5), "USD"), userId);

        Assert.Equal(250_000m, created.ConvertedAmount);
        Assert.Equal("VND", created.ConvertedCurrency);
        Assert.Equal(750_000m, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task DateWithoutOffset_IsVietnamTime()
    {
        var (userId, accountId, categoryId) = await SeedAsync(1_000_000m);

        var created = await CreateAsync(
            Expense(accountId, categoryId, 1m, new DateTime(2026, 6, 5)), userId);

        Assert.Equal(
            new DateTime(2026, 6, 4, 17, 0, 0, DateTimeKind.Utc),
            created.TransactionDate);
    }

    [Fact]
    public async Task ParentCategory_IsRejected()
    {
        var (userId, accountId, parentId) = await SeedAsync(1_000_000m);
        await fixture.AddCategoryAsync(userId, "Cà phê", parentId);

        await Assert.ThrowsAsync<InvalidOperationException>(() => CreateAsync(
            Expense(accountId, parentId, 1m, new DateTime(2026, 6, 5)), userId));
    }

    [Fact]
    public async Task Transfer_MovesMoneyBetweenAccounts()
    {
        var (userId, fromId, _) = await SeedAsync(1_000_000m);
        var toId = await fixture.AddAccountAsync(userId, 0m);

        await using var db = fixture.CreateContext();
        await Service(db).TransferAsync(new TransferRequest
        {
            FromAccountId = fromId, ToAccountId = toId, Amount = 400_000m
        }, userId);

        Assert.Equal(600_000m, await fixture.GetBalanceAsync(fromId));
        Assert.Equal(400_000m, await fixture.GetBalanceAsync(toId));
    }

    [Fact]
    public async Task ConcurrentExpenses_NeverOverdraw()
    {
        var (userId, accountId, categoryId) = await SeedAsync(1_000_000m);

        var attempts = Enumerable.Range(0, 6).Select(async _ =>
        {
            try
            {
                await CreateAsync(
                    Expense(accountId, categoryId, 300_000m, new DateTime(2026, 6, 5)), userId);
                return true;
            }
            catch (InvalidOperationException)
            {
                return false;
            }
        });

        Assert.Equal(3, (await Task.WhenAll(attempts)).Count(succeeded => succeeded));
        Assert.Equal(100_000m, await fixture.GetBalanceAsync(accountId));
    }

    [Fact]
    public async Task DailySummary_GroupsByVietnamDay()
    {
        var (userId, accountId, categoryId) = await SeedAsync(1_000_000m);
        // 01:00 ngày 6/6 giờ Việt Nam vẫn là ngày 5/6 theo UTC.
        await CreateAsync(
            Expense(accountId, categoryId, 50_000m, new DateTime(2026, 6, 6, 1, 0, 0)), userId);

        await using var db = fixture.CreateContext();
        var summary = await new AnalyticsService(db, new FakeCurrencyService(), new NoPlannedExpenses())
            .GetDailySummaryAsync(
                userId,
                new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc),
                new DateTime(2026, 6, 30, 0, 0, 0, DateTimeKind.Utc),
                "VND");

        Assert.Equal("2026-06-06", Assert.Single(summary.Labels));
    }
}
