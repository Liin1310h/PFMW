using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Testcontainers.PostgreSql;

namespace ExpenseTrackerAPI.Tests;

/// <summary>
/// PostgreSQL thật trong Docker, vì code dùng FOR UPDATE.
/// Các test dùng chung một database, mỗi test tạo người dùng riêng.
/// </summary>
public sealed class DatabaseFixture : IAsyncLifetime
{
    private readonly PostgreSqlContainer _container =
        new PostgreSqlBuilder().WithImage("postgres:15-alpine").Build();

    public async Task InitializeAsync()
    {
        await _container.StartAsync();

        await using var db = CreateContext();
        await db.Database.MigrateAsync();
    }

    public Task DisposeAsync() => _container.DisposeAsync().AsTask();

    public AppDbContext CreateContext()
    {
        return new AppDbContext(
            new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql(_container.GetConnectionString())
                .Options);
    }

    public async Task<int> AddUserAsync()
    {
        await using var db = CreateContext();

        var user = new User
        {
            Email = $"{Guid.NewGuid():N}@example.com",
            PasswordHash = "x",
            FullName = "Test"
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();

        return user.Id;
    }

    public async Task<int> AddAccountAsync(
        int userId,
        decimal balance,
        string currency = "VND")
    {
        await using var db = CreateContext();

        var account = new Account
        {
            UserId = userId,
            Name = "Ví",
            Balance = balance,
            Currency = currency
        };

        db.Accounts.Add(account);
        await db.SaveChangesAsync();

        return account.Id;
    }

    public async Task<int> AddCategoryAsync(
        int userId,
        string name,
        int? parentId = null,
        SpendingPriority priority = SpendingPriority.Flexible)
    {
        await using var db = CreateContext();

        var category = new UserCategory
        {
            UserId = userId,
            Name = name,
            NormalizedName = name.ToLowerInvariant(),
            Type = CategoryType.Expense,
            ParentCategoryId = parentId,
            SpendingPriority = priority
        };

        db.UserCategories.Add(category);
        await db.SaveChangesAsync();

        return category.Id;
    }

    public async Task<decimal> GetBalanceAsync(int accountId)
    {
        await using var db = CreateContext();

        return await db.Accounts
            .Where(x => x.Id == accountId)
            .Select(x => x.Balance)
            .SingleAsync();
    }
}

[CollectionDefinition(Name)]
public sealed class DatabaseCollection : ICollectionFixture<DatabaseFixture>
{
    public const string Name = "database";
}
