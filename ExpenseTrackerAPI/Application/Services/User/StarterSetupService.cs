using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class StarterSetupService : IStarterSetupService
{
    private const decimal MaxOpeningBalance = 1_000_000_000_000m;

    /// <summary>Dùng khi admin chưa tạo danh mục mẫu nào.</summary>
    private static readonly (string Name, string EnglishName, string Icon, CategoryType Type, SpendingPriority Priority)[]
        DefaultCategories =
        [
            ("Ăn uống", "Food", "Utensils", CategoryType.Expense, SpendingPriority.Essential),
            ("Cà phê, trà sữa", "Coffee and tea", "Coffee", CategoryType.Expense, SpendingPriority.Discretionary),
            ("Đi lại", "Transport", "Bus", CategoryType.Expense, SpendingPriority.Essential),
            ("Mua sắm", "Shopping", "ShoppingBag", CategoryType.Expense, SpendingPriority.Flexible),
            ("Giải trí", "Entertainment", "Gamepad2", CategoryType.Expense, SpendingPriority.Discretionary),
            ("Học tập", "Education", "BookOpen", CategoryType.Expense, SpendingPriority.Essential),
            ("Khoản chi khác", "Other expenses", "Tag", CategoryType.Expense, SpendingPriority.Flexible),
            ("Sức khỏe", "Health", "HeartPulse", CategoryType.Expense, SpendingPriority.Essential),
            ("Hóa đơn", "Bills", "Receipt", CategoryType.Expense, SpendingPriority.Essential),
            ("Tiền nhà", "Rent", "Home", CategoryType.Expense, SpendingPriority.Mandatory),
            ("Lương", "Salary", "Briefcase", CategoryType.Income, SpendingPriority.Essential),
            ("Gia đình gửi", "From family", "Heart", CategoryType.Income, SpendingPriority.Essential),
            ("Khoản thu khác", "Other income", "Tag", CategoryType.Income, SpendingPriority.Essential)
        ];

    private readonly AppDbContext _context;
    private readonly IUserCategoryService _categoryService;

    public StarterSetupService(
        AppDbContext context,
        IUserCategoryService categoryService)
    {
        _context = context;
        _categoryService = categoryService;
    }

    public async Task SetupAsync(int userId, StarterSetupRequest request)
    {
        if (request.OpeningBalance is < 0m or > MaxOpeningBalance)
            throw new ArgumentException("Số tiền đang có không hợp lệ.");

        var currency = (request.Currency ?? string.Empty).Trim().ToUpperInvariant();

        if (currency.Length != 3)
            throw new ArgumentException("Đơn vị tiền tệ không hợp lệ.");

        var english = request.Language == "en";

        // InitializeFromTemplatesAsync tự mở transaction nên phải chạy trước.
        if (!await _context.UserCategories.AnyAsync(x => x.UserId == userId))
        {
            var templateIds = await _context.CategoryTemplates
                .Where(x =>
                    x.IsActive &&
                    !x.IsFallback &&
                    (x.ParentTemplateId == null || x.ParentTemplate!.IsActive))
                .OrderBy(x => x.ParentTemplateId.HasValue)
                .ThenBy(x => x.SortOrder)
                .Select(x => x.Id)
                .Take(100)
                .ToListAsync();

            if (templateIds.Count > 0)
            {
                await _categoryService.InitializeFromTemplatesAsync(
                    userId,
                    new InitializeCategoriesFromTemplatesRequest { TemplateIds = templateIds });
            }
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();

        // Khóa người dùng để hai lần bấm liên tiếp không tạo trùng.
        _ = await _context.Users
            .FromSqlInterpolated($"""
                SELECT * FROM "Users" WHERE "Id" = {userId} FOR UPDATE
                """)
            .SingleOrDefaultAsync()
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        if (!await _context.UserCategories.AnyAsync(x => x.UserId == userId))
        {
            _context.UserCategories.AddRange(DefaultCategories.Select((item, index) =>
                new UserCategory
                {
                    UserId = userId,
                    Name = english ? item.EnglishName : item.Name,
                    NormalizedName = UserCategoryService.NormalizeName(
                        english ? item.EnglishName : item.Name),
                    Icon = item.Icon,
                    Color = "#56488F",
                    Type = item.Type,
                    SpendingPriority = item.Priority,
                    SortOrder = index
                }));
        }

        var accounts = await _context.Accounts
            .Where(x => x.UserId == userId)
            .Select(x => new { x.Name, x.IsArchived })
            .ToListAsync();

        if (accounts.All(x => x.IsArchived))
        {
            // Tài khoản lưu trữ vẫn giữ tên cũ.
            var cashName = english ? "Cash" : "Tiền mặt";
            var name = cashName;
            for (var i = 2; accounts.Any(x => x.Name == name); i++)
                name = $"{cashName} {i}";

            _context.Accounts.Add(new Account
            {
                UserId = userId,
                Name = name,
                Type = "Cash",
                Balance = request.OpeningBalance,
                Currency = currency
            });
        }

        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
    }
}
