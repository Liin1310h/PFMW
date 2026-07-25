using ExpenseTrackerAPI.Infrastructure.Data;
using ExpenseTrackerAPI.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.DTOs;

namespace ExpenseTrackerAPI.Application.Services;

public class AccountService : IAccountService
{
    private readonly AppDbContext _context;

    public AccountService(AppDbContext context)
    {
        _context = context;
    }

    /// <summary>
    /// Lấy các tài khoản đang hoạt động của người dùng.
    /// </summary>
   public async Task<AccountsResponseDto> GetAccountsByUserIdAsync(
    int userId,
    bool includeArchived = false)
{
    var accounts = await _context.Accounts
        .AsNoTracking()
        .Where(a =>
            a.UserId == userId &&
            (includeArchived || !a.IsArchived))
        .OrderBy(a => a.IsArchived)
        .ThenBy(a => a.Name)
        .Select(a => new AccountDto
        {
            Id = a.Id,
            Name = a.Name,
            Type = a.Type,
            Currency = a.Currency,
            Balance = a.Balance,
            Color = a.Color,
            Logo = a.Logo,
            IsArchived = a.IsArchived
        })
        .ToListAsync();

    return new AccountsResponseDto
    {
        Accounts = accounts,

        /*
         * Tài khoản lưu trữ vẫn được trả về để quản lý,
         * nhưng không cộng vào tổng số dư đang hoạt động.
         */
        TotalBalance = accounts
            .Where(a => !a.IsArchived)
            .Sum(a => a.Balance)
    };
}

    /// <summary>
    /// Lấy chi tiết tài khoản.
    /// Tài khoản đã lưu trữ vẫn có thể được xem để tra cứu lịch sử.
    /// </summary>
    public async Task<AccountDetailDto?> GetAccountByIdAsync(int id, int userId)
    {
        var account = await _context.Accounts
            .AsNoTracking()
            .FirstOrDefaultAsync(a =>
                a.Id == id &&
                a.UserId == userId);

        if (account == null)
            return null;

        var now = DateTime.UtcNow;

        var startOfMonth = new DateTime(
            now.Year,
            now.Month,
            1,
            0,
            0,
            0,
            DateTimeKind.Utc);

        var startOfNextMonth = startOfMonth.AddMonths(1);

        var transactions = await _context.Transactions
            .AsNoTracking()
            .Include(t => t.UserCategory)
            .Where(t =>
                t.UserId == userId &&
                (t.FromAccountId == id || t.ToAccountId == id) &&
                t.TransactionDate >= startOfMonth &&
                t.TransactionDate < startOfNextMonth)
            .OrderByDescending(t => t.TransactionDate)
            .ToListAsync();

        var totalIn = transactions
            .Where(t => t.ToAccountId == id)
            .Sum(t => GetAmountInAccountCurrency(t, account.Currency));

        var totalOut = transactions
            .Where(t => t.FromAccountId == id)
            .Sum(t => GetAmountInAccountCurrency(t, account.Currency));

        return new AccountDetailDto
        {
            Id = account.Id,
            Name = account.Name,
            Type = account.Type,
            Currency = account.Currency,
            Balance = account.Balance,
            Logo = account.Logo,

            TransactionCountThisMonth = transactions.Count,
            TotalInThisMonth = totalIn,
            TotalOutThisMonth = totalOut,

            TransactionsThisMonth = transactions
                .Select(t => new AccountTransactionDto
                {
                    Id = t.Id,
                    Amount = GetAmountInAccountCurrency(
                        t,
                        account.Currency),
                    Currency = account.Currency,
                    Type = (int)t.Type,
                    Note = t.Note,
                    TransactionDate = t.TransactionDate,
                    CategoryName = t.UserCategory?.Name
                })
                .ToList()
        };
    }

    public async Task<Account> CreateAccountAsync(
        CreateAccountRequest request,
        int userId)
    {
        ValidateCreateAccountRequest(request);

        var normalizedName = request.Name.Trim();
        var normalizedType = request.Type.Trim();
        var normalizedCurrency = request.Currency
            .Trim()
            .ToUpperInvariant();

        var isDuplicated = await IsAccountNameDuplicatedAsync(
            userId,
            normalizedName);

        if (isDuplicated)
        {
            throw new InvalidOperationException(
                "Tên tài khoản đã tồn tại.");
        }

        var account = new Account
        {
            Name = normalizedName,
            Type = normalizedType,
            Balance = request.Balance,
            Currency = normalizedCurrency,
            Color = NormalizeOptionalText(request.Color),
            Logo = NormalizeOptionalText(request.Logo),

            UserId = userId,
            IsArchived = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = null
        };

        _context.Accounts.Add(account);
        await _context.SaveChangesAsync();

        return account;
    }

    public async Task UpdateAccountAsync(int id,Account account,int userId)
    {
        var existing = await _context.Accounts
            .FirstOrDefaultAsync(a =>
                a.Id == id &&
                a.UserId == userId);

        if (existing == null)
        {
            throw new KeyNotFoundException(
                "Không tìm thấy tài khoản hoặc bạn không có quyền.");
        }

        ValidateAccount(account);

        var normalizedName = account.Name.Trim();
        var normalizedCurrency = account.Currency
            .Trim()
            .ToUpperInvariant();

        var isDuplicated = await IsAccountNameDuplicatedAsync(
            userId,
            normalizedName,
            excludeAccountId: id);

        if (isDuplicated)
        {
            throw new InvalidOperationException(
                "Tên tài khoản đã tồn tại.");
        }

        var hasTransactions = await HasTransactionsAsync(id);

        if (hasTransactions &&
            !string.Equals(
                existing.Currency,
                normalizedCurrency,
                StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Không thể thay đổi tiền tệ của tài khoản đã phát sinh giao dịch.");
        }

        if (hasTransactions && existing.Balance != account.Balance)
        {
            throw new InvalidOperationException(
                "Không thể sửa trực tiếp số dư của tài khoản đã phát sinh giao dịch.");
        }

        existing.Name = normalizedName;
        existing.Type = account.Type.Trim();
        existing.Logo = account.Logo;
        existing.Color = account.Color;

        // Chỉ được sửa Currency và Balance khi chưa có giao dịch.
        if (!hasTransactions)
        {
            existing.Currency = normalizedCurrency;
            existing.Balance = account.Balance;
        }

        existing.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Ngừng hoạt động/lưu trữ tài khoản.
    /// Tài khoản vẫn được giữ lại để phục vụ lịch sử giao dịch.
    /// </summary>
    public async Task ArchiveAccountAsync(int id, int userId)
    {
        var account = await _context.Accounts
            .FirstOrDefaultAsync(a =>
                a.Id == id &&
                a.UserId == userId);

        if (account == null)
            throw new KeyNotFoundException("Tài khoản không tồn tại.");

        if (account.IsArchived)
            return;

        account.IsArchived = true;
        account.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Khôi phục tài khoản đã lưu trữ.
    /// </summary>
    public async Task RestoreAccountAsync(int id, int userId)
    {
        var account = await _context.Accounts
            .FirstOrDefaultAsync(a =>
                a.Id == id &&
                a.UserId == userId);

        if (account == null)
            throw new KeyNotFoundException("Tài khoản không tồn tại.");

        if (!account.IsArchived)
            return;

        account.IsArchived = false;
        account.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
    }

    /// <summary>
    /// Chỉ xóa cứng tài khoản chưa phát sinh giao dịch.
    /// </summary>
    public async Task DeleteAccountAsync(int id, int userId)
    {
        var account = await _context.Accounts
            .FirstOrDefaultAsync(a =>
                a.Id == id &&
                a.UserId == userId);

        if (account == null)
            throw new KeyNotFoundException("Tài khoản không tồn tại.");

        var hasTransactions = await HasTransactionsAsync(id);

        if (hasTransactions)
        {
            throw new InvalidOperationException(
                "Tài khoản đã phát sinh giao dịch và không thể xóa. " +
                "Hãy lưu trữ tài khoản thay vì xóa.");
        }

        _context.Accounts.Remove(account);
        await _context.SaveChangesAsync();
    }

    private async Task<bool> HasTransactionsAsync(int accountId)
    {
        return await _context.Transactions.AnyAsync(t =>
            t.FromAccountId == accountId ||
            t.ToAccountId == accountId);
    }

    private async Task<bool> IsAccountNameDuplicatedAsync(int userId,string name,int? excludeAccountId = null)
    {
        var normalizedName = name.Trim().ToLowerInvariant();

        return await _context.Accounts.AnyAsync(a =>
            a.UserId == userId &&
            a.Name.ToLower() == normalizedName &&
            (!excludeAccountId.HasValue ||
             a.Id != excludeAccountId.Value));
    }

    private static void ValidateCreateAccountRequest(
        CreateAccountRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (string.IsNullOrWhiteSpace(request.Name))
        {
            throw new ArgumentException(
                "Tên tài khoản không được để trống.");
        }

        if (request.Name.Trim().Length > 100)
        {
            throw new ArgumentException(
                "Tên tài khoản không được vượt quá 100 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(request.Type))
        {
            throw new ArgumentException(
                "Loại tài khoản không được để trống.");
        }

        if (request.Type.Trim().Length > 30)
        {
            throw new ArgumentException(
                "Loại tài khoản không được vượt quá 30 ký tự.");
        }

        if (string.IsNullOrWhiteSpace(request.Currency))
        {
            throw new ArgumentException(
                "Tiền tệ không được để trống.");
        }

        if (request.Currency.Trim().Length > 10)
        {
            throw new ArgumentException(
                "Mã tiền tệ không được vượt quá 10 ký tự.");
        }

        if (request.Balance < 0)
        {
            throw new ArgumentException(
                "Số dư tài khoản không được nhỏ hơn 0.");
        }

        if (request.Color?.Trim().Length > 20)
        {
            throw new ArgumentException(
                "Màu tài khoản không được vượt quá 20 ký tự.");
        }

        if (request.Logo?.Trim().Length > 500)
        {
            throw new ArgumentException(
                "Đường dẫn logo không được vượt quá 500 ký tự.");
        }
    }

    private static string? NormalizeOptionalText(string? value)
    {
        return string.IsNullOrWhiteSpace(value)
            ? null
            : value.Trim();
    }

    private static void ValidateAccount(Account account)
    {
        if (string.IsNullOrWhiteSpace(account.Name))
            throw new ArgumentException(
                "Tên tài khoản không được để trống.");

        if (string.IsNullOrWhiteSpace(account.Type))
            throw new ArgumentException(
                "Loại tài khoản không được để trống.");

        if (string.IsNullOrWhiteSpace(account.Currency))
            throw new ArgumentException(
                "Tiền tệ không được để trống.");

        if (account.Balance < 0)
        {
            throw new ArgumentException(
                "Số dư tài khoản không được nhỏ hơn 0.");
        }
    }

    /// <summary>
    /// Lấy số tiền của giao dịch theo tiền tệ của Account.
    /// </summary>
    private static decimal GetAmountInAccountCurrency(Transaction transaction,string accountCurrency)
    {
        if (string.Equals(
                transaction.Currency,
                accountCurrency,
                StringComparison.OrdinalIgnoreCase))
        {
            return transaction.Amount;
        }

        if (transaction.ConvertedAmount.HasValue &&
            string.Equals(
                transaction.ConvertedCurrency,
                accountCurrency,
                StringComparison.OrdinalIgnoreCase))
        {
            return transaction.ConvertedAmount.Value;
        }

        throw new InvalidOperationException(
            $"Không xác định được số tiền của giao dịch " +
            $"{transaction.Id} theo tiền tệ {accountCurrency}.");
    }
}