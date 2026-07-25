using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.Admin;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services.Admin;

public class AdminDashboardService : IAdminDashboardService
{
    private readonly AppDbContext _context;

    public AdminDashboardService(AppDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Lấy số liệu tổng quan cho dashboard Admin.
    /// </summary>
    public async Task<AdminDashboardDto> GetDashboardAsync()
    {
        var timeZone = GetVietnamTimeZone();

        var localNow = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.UtcNow,
            timeZone);

        var currentMonthLocalStart = new DateTime(
            localNow.Year,
            localNow.Month,
            1);

        var nextMonthLocalStart =
            currentMonthLocalStart.AddMonths(1);

        var currentMonthStartUtc = ConvertLocalToUtc(
            currentMonthLocalStart,
            timeZone);

        var nextMonthStartUtc = ConvertLocalToUtc(
            nextMonthLocalStart,
            timeZone);

        var totalUsers = await _context.Users.CountAsync();

        var activeUsers = await _context.Users.CountAsync(
            user => user.IsActive);

        var newUsersThisMonth = await _context.Users.CountAsync(
            user =>
                user.CreatedAt >= currentMonthStartUtc &&
                user.CreatedAt < nextMonthStartUtc);

        var totalTransactions =
            await _context.Transactions.CountAsync();

        var totalBudgets =
            await _context.Budgets.CountAsync();

        var activeLoans = await _context.Loans.CountAsync(
            loan => loan.Status == LoanStatus.Active);

        /*
         * Hiện đang tính toàn bộ UserCategory,
         * bao gồm cả Category đã lưu trữ.
         *
         * Nếu chỉ muốn Category hoạt động:
         * CountAsync(category => !category.IsArchived)
         */
        var userCategoryCount =
            await _context.UserCategories.CountAsync();

        var monthlyUsers = await GetMonthlyUsersAsync(
            currentMonthLocalStart,
            timeZone);

        var monthlyTransactions =
            await GetMonthlyTransactionsAsync(
                currentMonthLocalStart,
                timeZone);

        var topUsers = await GetTopUsersAsync();

        return new AdminDashboardDto
        {
            TotalUsers = totalUsers,
            ActiveUsers = activeUsers,
            InactiveUsers = totalUsers - activeUsers,
            NewUsersThisMonth = newUsersThisMonth,

            TotalTransactions = totalTransactions,
            TotalBudgets = totalBudgets,
            ActiveLoans = activeLoans,
            CategoryTemplates = await _context.CategoryTemplates.CountAsync(),
            UserCategories = userCategoryCount,

            MonthlyUsers = monthlyUsers,
            MonthlyTransactions = monthlyTransactions,
            TopUsers = topUsers
        };
    }

    /// <summary>
    /// Lấy số người dùng mới theo từng tháng
    /// trong sáu tháng gần nhất.
    /// </summary>
    private async Task<List<MonthlyStatDto>>
        GetMonthlyUsersAsync(
            DateTime currentMonthLocalStart,
            TimeZoneInfo timeZone)
    {
        var result = new List<MonthlyStatDto>();

        for (var index = 0; index < 6; index++)
        {
            var localMonthStart =
                currentMonthLocalStart.AddMonths(-5 + index);

            var localNextMonthStart =
                localMonthStart.AddMonths(1);

            var monthStartUtc = ConvertLocalToUtc(
                localMonthStart,
                timeZone);

            var nextMonthStartUtc = ConvertLocalToUtc(
                localNextMonthStart,
                timeZone);

            var count = await _context.Users.CountAsync(user =>
                user.CreatedAt >= monthStartUtc &&
                user.CreatedAt < nextMonthStartUtc);

            result.Add(new MonthlyStatDto
            {
                Label = localMonthStart.ToString("MM/yyyy"),
                Value = count
            });
        }

        return result;
    }

    /// <summary>
    /// Lấy số giao dịch theo từng tháng
    /// trong sáu tháng gần nhất.
    /// </summary>
    private async Task<List<MonthlyStatDto>>
        GetMonthlyTransactionsAsync(
            DateTime currentMonthLocalStart,
            TimeZoneInfo timeZone)
    {
        var result = new List<MonthlyStatDto>();

        for (var index = 0; index < 6; index++)
        {
            var localMonthStart =
                currentMonthLocalStart.AddMonths(-5 + index);

            var localNextMonthStart =
                localMonthStart.AddMonths(1);

            var monthStartUtc = ConvertLocalToUtc(
                localMonthStart,
                timeZone);

            var nextMonthStartUtc = ConvertLocalToUtc(
                localNextMonthStart,
                timeZone);

            var count = await _context.Transactions.CountAsync(
                transaction =>
                    transaction.TransactionDate >= monthStartUtc &&
                    transaction.TransactionDate < nextMonthStartUtc);

            result.Add(new MonthlyStatDto
            {
                Label = localMonthStart.ToString("MM/yyyy"),
                Value = count
            });
        }

        return result;
    }

    /// <summary>
    /// Lấy năm người dùng có nhiều giao dịch nhất.
    /// </summary>
    private async Task<List<TopUserDto>> GetTopUsersAsync()
    {
        return await _context.Users
            .AsNoTracking()
            .Where(user => user.Role == "User")
            .Select(user => new TopUserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,

                TransactionCount =
                    _context.Transactions.Count(transaction =>
                        transaction.UserId == user.Id),

                AccountCount =
                    _context.Accounts.Count(account =>
                        account.UserId == user.Id),

                /*
                 * Budget không còn UserId.
                 * Quyền sở hữu được xác định qua UserCategory.
                 */
                BudgetCount =
                    _context.Budgets.Count(budget =>
                        budget.UserCategory.UserId == user.Id),

                LoanCount =
                    _context.Loans.Count(loan =>
                        loan.UserId == user.Id)
            })
            .OrderByDescending(user =>
                user.TransactionCount)
            .ThenByDescending(user =>
                user.AccountCount)
            .ThenByDescending(user =>
                user.BudgetCount)
            .Take(5)
            .ToListAsync();
    }

    private static DateTime ConvertLocalToUtc(
        DateTime localDateTime,
        TimeZoneInfo timeZone)
    {
        var unspecifiedDateTime = DateTime.SpecifyKind(
            localDateTime,
            DateTimeKind.Unspecified);

        return TimeZoneInfo.ConvertTimeToUtc(
            unspecifiedDateTime,
            timeZone);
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