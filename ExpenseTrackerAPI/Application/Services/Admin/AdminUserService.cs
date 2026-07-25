using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.Admin;
using ExpenseTrackerAPI.Application.Interfaces.Notifications;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using System.Data;

namespace ExpenseTrackerAPI.Application.Services.Admin;

public class AdminUserService : IAdminUserService
{
    private readonly AppDbContext _context;
    private readonly INotificationService _notificationService;
    private readonly IPushNotificationService _pushNotificationService;
    private readonly ILogger<AdminUserService> _logger;

    public AdminUserService(
        AppDbContext context,
        INotificationService notificationService,
        IPushNotificationService pushNotificationService,
        ILogger<AdminUserService> logger)
    {
        _context = context;
        _notificationService = notificationService;
        _pushNotificationService = pushNotificationService;
        _logger = logger;
    }

    /// <summary>
    /// Lấy danh sách người dùng có tìm kiếm, lọc,
    /// sắp xếp và phân trang.
    /// </summary>
    public async Task<PagedResultDto<AdminUserListItemDto>>
        GetUsersAsync(AdminUserQueryDto query)
    {
        var page = query.Page <= 0
            ? 1
            : query.Page;

        var pageSize = query.PageSize <= 0
            ? 20
            : Math.Min(query.PageSize, 100);

        var usersQuery = _context.Users
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var keyword = query.Search.Trim().ToLower();

            usersQuery = usersQuery.Where(user =>
                user.FullName.ToLower().Contains(keyword) ||
                user.Email.ToLower().Contains(keyword));
        }

        if (!string.IsNullOrWhiteSpace(query.Role) &&
            !string.Equals(
                query.Role,
                "all",
                StringComparison.OrdinalIgnoreCase))
        {
            var role = NormalizeRole(query.Role);

            usersQuery = usersQuery.Where(user =>
                user.Role == role);
        }

        if (query.IsActive.HasValue)
        {
            usersQuery = usersQuery.Where(user =>
                user.IsActive == query.IsActive.Value);
        }

        var projectedQuery = usersQuery.Select(user =>
            new AdminUserListItemDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt,
                LastLoginAt = user.LastLoginAt,

                AccountCount = _context.Accounts.Count(account =>
                    account.UserId == user.Id),

                TransactionCount = _context.Transactions.Count(
                    transaction =>
                        transaction.UserId == user.Id),

                // Budget không còn UserId.
                BudgetCount = _context.Budgets.Count(budget =>
                    budget.UserCategory.UserId == user.Id),

                LoanCount = _context.Loans.Count(loan =>
                    loan.UserId == user.Id)
            });

        projectedQuery = ApplySorting(
            projectedQuery,
            query.SortBy,
            query.SortDirection);

        var totalCount = await projectedQuery.CountAsync();

        var items = await projectedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        return new PagedResultDto<AdminUserListItemDto>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize,
            TotalPages = totalCount == 0
                ? 0
                : (int)Math.Ceiling(
                    totalCount / (double)pageSize)
        };
    }

    /// <summary>
    /// Lấy chi tiết một người dùng.
    /// </summary>
    public async Task<AdminUserDetailDto?>
        GetUserByIdAsync(int userId)
    {
        if (userId <= 0)
            return null;

        return await _context.Users
            .AsNoTracking()
            .Where(user => user.Id == userId)
            .Select(user => new AdminUserDetailDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                Role = user.Role,
                IsActive = user.IsActive,
                CreatedAt = user.CreatedAt,
                LastLoginAt = user.LastLoginAt,

                AccountCount = _context.Accounts.Count(account =>
                    account.UserId == user.Id),

                TransactionCount = _context.Transactions.Count(
                    transaction =>
                        transaction.UserId == user.Id),

                BudgetCount = _context.Budgets.Count(budget =>
                    budget.UserCategory.UserId == user.Id),

                LoanCount = _context.Loans.Count(loan =>
                    loan.UserId == user.Id),

                LastTransactionDate = _context.Transactions
                    .Where(transaction =>
                        transaction.UserId == user.Id)
                    .OrderByDescending(transaction =>
                        transaction.TransactionDate)
                    .Select(transaction =>
                        (DateTime?)transaction.TransactionDate)
                    .FirstOrDefault(),

                ActiveLoanCount = _context.Loans.Count(loan =>
                    loan.UserId == user.Id &&
                    loan.Status == LoanStatus.Active)
            })
            .FirstOrDefaultAsync();
    }

    /// <summary>
    /// Khóa hoặc mở khóa người dùng.
    /// </summary>
    public async Task UpdateUserStatusAsync(
        int userId,
        bool isActive,
        int currentAdminId)
    {
        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        User user;

        try
        {
            user = await _context.Users
                .FirstOrDefaultAsync(x => x.Id == userId)
                ?? throw new KeyNotFoundException(
                    "Người dùng không tồn tại.");

            if (user.IsActive == isActive)
            {
                await dbTransaction.CommitAsync();
                return;
            }

            if (user.Id == currentAdminId && !isActive)
            {
                throw new InvalidOperationException(
                    "Admin không thể tự khóa tài khoản của mình.");
            }

            if (IsAdmin(user.Role) &&
                user.IsActive &&
                !isActive)
            {
                var otherActiveAdminExists =
                    await _context.Users.AnyAsync(x =>
                        x.Id != user.Id &&
                        x.IsActive &&
                        x.Role == "Admin");

                if (!otherActiveAdminExists)
                {
                    throw new InvalidOperationException(
                        "Không thể khóa admin đang hoạt động cuối cùng của hệ thống.");
                }
            }

            user.IsActive = isActive;

            await _context.SaveChangesAsync();
            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }

        // Thông báo được gửi sau khi trạng thái đã commit.
        // Lỗi gửi push không làm thao tác khóa/mở khóa thất bại.
        await SendStatusChangedNotificationAsync(
            user,
            isActive);
    }

    /// <summary>
    /// Thay đổi quyền User/Admin.
    /// </summary>
    public async Task UpdateUserRoleAsync(
        int userId,
        string role,
        int currentAdminId)
    {
        var normalizedRole = NormalizeRole(role);

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable);

        try
        {
            var user = await _context.Users
                .FirstOrDefaultAsync(x => x.Id == userId)
                ?? throw new KeyNotFoundException(
                    "Người dùng không tồn tại.");

            if (string.Equals(
                    user.Role,
                    normalizedRole,
                    StringComparison.Ordinal))
            {
                await dbTransaction.CommitAsync();
                return;
            }

            var isDemotingAdmin =
                IsAdmin(user.Role) &&
                normalizedRole == "User";

            if (isDemotingAdmin)
            {
                if (user.Id == currentAdminId)
                {
                    throw new InvalidOperationException(
                        "Admin không thể tự hạ quyền tài khoản của mình.");
                }

                if (user.IsActive)
                {
                    var otherActiveAdminExists =
                        await _context.Users.AnyAsync(x =>
                            x.Id != user.Id &&
                            x.IsActive &&
                            x.Role == "Admin");

                    if (!otherActiveAdminExists)
                    {
                        throw new InvalidOperationException(
                            "Không thể hạ quyền admin đang hoạt động cuối cùng của hệ thống.");
                    }
                }
            }

            user.Role = normalizedRole;

            await _context.SaveChangesAsync();
            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }
    }

    private async Task SendStatusChangedNotificationAsync(
        User user,
        bool isActive)
    {
        var title = isActive
            ? "Tài khoản đã được mở khóa"
            : "Tài khoản đã bị khóa";

        var message = isActive
            ? "Tài khoản của bạn đã được quản trị viên mở khóa. Bạn có thể tiếp tục sử dụng hệ thống."
            : "Tài khoản của bạn đã bị quản trị viên khóa. Vui lòng liên hệ quản trị viên để được hỗ trợ.";

        var type = isActive
            ? "ACCOUNT_UNLOCKED"
            : "ACCOUNT_LOCKED";

        var referenceKey =
            $"{type.ToLowerInvariant()}:{user.Id}:{DateTime.UtcNow:yyyyMMddHHmmssfff}";

        try
        {
            await _notificationService.CreateAsync(
                userId: user.Id,
                title: title,
                message: message,
                type: type,
                redirectUrl: "/login",
                referenceKey: referenceKey);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(
                exception,
                "Không thể tạo thông báo thay đổi trạng thái cho User {UserId}.",
                user.Id);
        }

        try
        {
            await _pushNotificationService.SendToUserAsync(
                userId: user.Id,
                title: title,
                message: message,
                url: "/login");
        }
        catch (Exception exception)
        {
            _logger.LogWarning(
                exception,
                "Không thể gửi push notification thay đổi trạng thái cho User {UserId}.",
                user.Id);
        }
    }

    private static string NormalizeRole(string role)
    {
        if (string.IsNullOrWhiteSpace(role))
        {
            throw new ArgumentException(
                "Role không được để trống.");
        }

        if (string.Equals(
                role.Trim(),
                "User",
                StringComparison.OrdinalIgnoreCase))
        {
            return "User";
        }

        if (string.Equals(
                role.Trim(),
                "Admin",
                StringComparison.OrdinalIgnoreCase))
        {
            return "Admin";
        }

        throw new ArgumentException(
            "Role chỉ được phép là User hoặc Admin.");
    }

    private static bool IsAdmin(string role)
    {
        return string.Equals(
            role,
            "Admin",
            StringComparison.OrdinalIgnoreCase);
    }

    private static IQueryable<AdminUserListItemDto>
        ApplySorting(
            IQueryable<AdminUserListItemDto> query,
            string? sortBy,
            string? sortDirection)
    {
        var ascending = string.Equals(
            sortDirection,
            "asc",
            StringComparison.OrdinalIgnoreCase);

        return sortBy switch
        {
            "fullName" => ascending
                ? query.OrderBy(x => x.FullName)
                : query.OrderByDescending(x => x.FullName),

            "email" => ascending
                ? query.OrderBy(x => x.Email)
                : query.OrderByDescending(x => x.Email),

            "role" => ascending
                ? query.OrderBy(x => x.Role)
                : query.OrderByDescending(x => x.Role),

            "isActive" => ascending
                ? query.OrderBy(x => x.IsActive)
                : query.OrderByDescending(x => x.IsActive),

            "lastLoginAt" => ascending
                ? query.OrderBy(x => x.LastLoginAt)
                : query.OrderByDescending(x => x.LastLoginAt),

            "transactionCount" => ascending
                ? query.OrderBy(x => x.TransactionCount)
                : query.OrderByDescending(x => x.TransactionCount),

            "accountCount" => ascending
                ? query.OrderBy(x => x.AccountCount)
                : query.OrderByDescending(x => x.AccountCount),

            "budgetCount" => ascending
                ? query.OrderBy(x => x.BudgetCount)
                : query.OrderByDescending(x => x.BudgetCount),

            "loanCount" => ascending
                ? query.OrderBy(x => x.LoanCount)
                : query.OrderByDescending(x => x.LoanCount),

            _ => ascending
                ? query.OrderBy(x => x.CreatedAt)
                : query.OrderByDescending(x => x.CreatedAt)
        };
    }
}