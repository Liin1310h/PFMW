using ClosedXML.Excel;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public class TransactionService : ITransactionService
{
    private readonly AppDbContext _context;
    private readonly ICurrencyService _currencyService;
    private readonly IBudgetService _budgetService;
    private readonly ILogger<TransactionService> _logger;

    private static readonly TimeZoneInfo VietnamTimeZone =
        ResolveVietnamTimeZone();

    public TransactionService(
        AppDbContext context,
        ICurrencyService currencyService,
        IBudgetService budgetService,
        ILogger<TransactionService> logger)
    {
        _context = context;
        _currencyService = currencyService;
        _budgetService = budgetService;
        _logger = logger;
    }

    #region Validation and normalization

    private static void EnsureNormalTransactionType(TransactionType type)
    {
        if (type is not (TransactionType.Income or TransactionType.Expense))
        {
            throw new InvalidOperationException(
                "TransactionService chỉ hỗ trợ giao dịch thu hoặc chi.");
        }
    }

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        try
        {
            // Linux/Docker.
            return TimeZoneInfo.FindSystemTimeZoneById(
                "Asia/Ho_Chi_Minh");
        }
        catch (TimeZoneNotFoundException)
        {
            // Windows.
            return TimeZoneInfo.FindSystemTimeZoneById(
                "SE Asia Standard Time");
        }
    }

    private static DateTime NormalizeTransactionDate(DateTime? date)
    {
        if (!date.HasValue)
        {
            return DateTime.UtcNow;
        }

        if (date.Value.Kind == DateTimeKind.Utc)
        {
            return date.Value;
        }

        // Dữ liệu không có offset từ frontend được hiểu là giờ Việt Nam.
        var vietnamLocal = DateTime.SpecifyKind(
            date.Value,
            DateTimeKind.Unspecified);

        return TimeZoneInfo.ConvertTimeToUtc(
            vietnamLocal,
            VietnamTimeZone);
    }

    private static DateTime ConvertVietnamLocalToUtc(DateTime date)
    {
        var vietnamLocal = DateTime.SpecifyKind(
            date,
            DateTimeKind.Unspecified);

        return TimeZoneInfo.ConvertTimeToUtc(
            vietnamLocal,
            VietnamTimeZone);
    }

    private static DateTime ConvertUtcToVietnamTime(DateTime date)
    {
        var utcDate = date.Kind == DateTimeKind.Utc
            ? date
            : DateTime.SpecifyKind(date, DateTimeKind.Utc);

        return TimeZoneInfo.ConvertTimeFromUtc(
            utcDate,
            VietnamTimeZone);
    }

    private static DateOnly GetVietnamDate(DateTime date)
    {
        return DateOnly.FromDateTime(
            ConvertUtcToVietnamTime(date));
    }

    private static string NormalizeCurrency(string? currency)
    {
        return string.IsNullOrWhiteSpace(currency)
            ? "VND"
            : currency.Trim().ToUpperInvariant();
    }

    private static ForecastTreatment ResolveForecastTreatment(
        TransactionType transactionType,
        ForecastTreatment? requestedTreatment,
        ForecastTreatment currentTreatment = ForecastTreatment.Normal)
    {
        if (transactionType != TransactionType.Expense)
        {
            return ForecastTreatment.Normal;
        }

        var treatment = requestedTreatment ?? currentTreatment;

        if (!Enum.IsDefined(typeof(ForecastTreatment), treatment))
        {
            throw new ArgumentException(
                "Cách xử lý dự báo không hợp lệ.");
        }

        return treatment;
    }

    #endregion

    #region Row locking

    /// <summary>
    /// Khóa dòng tài khoản bằng PostgreSQL FOR UPDATE.
    /// Phải được gọi sau khi database transaction đã bắt đầu.
    /// </summary>
    private async Task<Account> GetOwnedAccountForUpdateAsync(
        int accountId,
        int userId)
    {
        var account = await _context.Accounts
            .FromSqlInterpolated($"""
                SELECT *
                FROM "Accounts"
                WHERE "Id" = {accountId}
                  AND "UserId" = {userId}
                FOR UPDATE
                """)
            .SingleOrDefaultAsync();

        return account
            ?? throw new KeyNotFoundException(
                "Tài khoản không tồn tại hoặc không thuộc quyền sở hữu của bạn.");
    }

    private async Task<Account> GetOwnedActiveAccountForUpdateAsync(
        int accountId,
        int userId)
    {
        var account = await GetOwnedAccountForUpdateAsync(
            accountId,
            userId);

        if (account.IsArchived)
        {
            throw new InvalidOperationException(
                "Không thể sử dụng tài khoản đã ngừng hoạt động.");
        }

        return account;
    }

    /// <summary>
    /// Khóa dòng giao dịch để tránh hai request sửa/xóa cùng lúc.
    /// </summary>
    private async Task<Transaction> GetOwnedTransactionForUpdateAsync(
        int transactionId,
        int userId,
        bool loadImages)
    {
        var transaction = await _context.Transactions
            .FromSqlInterpolated($"""
                SELECT *
                FROM "Transactions"
                WHERE "Id" = {transactionId}
                  AND "UserId" = {userId}
                FOR UPDATE
                """)
            .SingleOrDefaultAsync()
            ?? throw new KeyNotFoundException(
                "Giao dịch không tồn tại.");

        if (loadImages)
        {
            await _context.Entry(transaction)
                .Collection(t => t.TransactionImages)
                .LoadAsync();
        }

        return transaction;
    }

    #endregion

    #region Category validation

    private static CategoryType GetRequiredCategoryType(
        TransactionType transactionType)
    {
        return transactionType switch
        {
            TransactionType.Expense => CategoryType.Expense,
            TransactionType.Income => CategoryType.Income,
            _ => throw new InvalidOperationException(
                "Loại giao dịch không sử dụng danh mục.")
        };
    }

    private async Task<UserCategory> GetValidUserCategoryAsync(
        int? userCategoryId,
        int userId,
        TransactionType transactionType,
        int? allowArchivedCategoryId = null)
    {
        if (!userCategoryId.HasValue ||
            userCategoryId.Value <= 0)
        {
            throw new ArgumentException(
                "Vui lòng chọn danh mục cho giao dịch.");
        }

        var category = await _context.UserCategories
            .FirstOrDefaultAsync(c =>
                c.Id == userCategoryId.Value &&
                c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Danh mục không tồn tại hoặc không thuộc quyền sở hữu của bạn.");
        }

        var requiredType =
            GetRequiredCategoryType(transactionType);

        if (category.Type != requiredType)
        {
            throw new InvalidOperationException(
                transactionType == TransactionType.Expense
                    ? "Giao dịch chi phải sử dụng danh mục chi."
                    : "Giao dịch thu phải sử dụng danh mục thu.");
        }

        if (category.IsArchived &&
            category.Id != allowArchivedCategoryId)
        {
            throw new InvalidOperationException(
                "Không thể sử dụng danh mục đã lưu trữ.");
        }

        var hasChildren =
            await _context.UserCategories.AnyAsync(c =>
                c.ParentCategoryId == category.Id &&
                c.UserId == userId);

        if (hasChildren)
        {
            throw new InvalidOperationException(
                "Không thể gắn giao dịch trực tiếp vào danh mục cha. " +
                "Vui lòng chọn một danh mục con.");
        }

        return category;
    }

    #endregion

    #region Currency and balance helpers

    private async Task<decimal> ConvertIfNeededAsync(
        decimal amount,
        string fromCurrency,
        string toCurrency)
    {
        if (string.Equals(
                fromCurrency,
                toCurrency,
                StringComparison.OrdinalIgnoreCase))
        {
            return amount;
        }

        return await _currencyService.ConvertAsync(
            amount,
            fromCurrency,
            toCurrency);
    }

    private static bool HasStoredConvertedAmountForAccount(
        Transaction transaction,
        Account account)
    {
        if (!transaction.ConvertedAmount.HasValue)
        {
            return false;
        }

        // Hỗ trợ dữ liệu cũ có ConvertedAmount nhưng chưa lưu ConvertedCurrency.
        return string.IsNullOrWhiteSpace(
                   transaction.ConvertedCurrency) ||
               string.Equals(
                   transaction.ConvertedCurrency,
                   account.Currency,
                   StringComparison.OrdinalIgnoreCase);
    }

    private static decimal GetAppliedAmountForAccount(
        Transaction transaction,
        Account account)
    {
        if (string.Equals(
                transaction.Currency,
                account.Currency,
                StringComparison.OrdinalIgnoreCase))
        {
            return transaction.Amount;
        }

        if (HasStoredConvertedAmountForAccount(
                transaction,
                account))
        {
            return transaction.ConvertedAmount!.Value;
        }

        throw new InvalidOperationException(
            $"Không tìm thấy số tiền quy đổi đã lưu của giao dịch {transaction.Id} " +
            $"cho tài khoản {account.Id}.");
    }

    private static decimal GetAppliedAmountByStoredRate(
        Transaction transaction,
        decimal newAmount,
        Account account)
    {
        if (transaction.Amount <= 0)
        {
            throw new InvalidOperationException(
                "Số tiền cũ của giao dịch không hợp lệ.");
        }

        if (string.Equals(
                transaction.Currency,
                account.Currency,
                StringComparison.OrdinalIgnoreCase))
        {
            return newAmount;
        }

        if (!HasStoredConvertedAmountForAccount(
                transaction,
                account))
        {
            throw new InvalidOperationException(
                "Không tìm thấy tỷ giá cũ đã lưu của giao dịch để cập nhật số tiền.");
        }

        var oldRate =
            transaction.ConvertedAmount!.Value /
            transaction.Amount;

        return newAmount * oldRate;
    }

    private enum AccountBalanceEffect
    {
        None = 0,
        Inflow = 1,
        Outflow = 2
    }

    private static AccountBalanceEffect GetAccountBalanceEffect(
        Transaction transaction,
        int accountId)
    {
        var isFrom =
            transaction.FromAccountId == accountId;

        var isTo =
            transaction.ToAccountId == accountId;

        if (isFrom && !isTo)
        {
            return AccountBalanceEffect.Outflow;
        }

        if (isTo && !isFrom)
        {
            return AccountBalanceEffect.Inflow;
        }

        return AccountBalanceEffect.None;
    }

    private static int? GetSnapshotAccountId(
        Transaction transaction)
    {
        // Transaction chỉ có một cặp BalanceBefore/BalanceAfter.
        // Với transfer, cặp này đại diện cho tài khoản nguồn.
        return transaction.FromAccountId ??
               transaction.ToAccountId;
    }

    /// <summary>
    /// Tái dựng BalanceBefore/BalanceAfter theo thứ tự thời gian.
    /// Có tính cả transfer vào tài khoản đích để các snapshot sau đó không sai.
    /// </summary>
    private async Task RebuildAccountBalanceSnapshotsAsync(
        Account account,
        int userId)
    {
        var transactions = await _context.Transactions
            .Where(t =>
                t.UserId == userId &&
                (t.FromAccountId == account.Id ||
                 t.ToAccountId == account.Id))
            .OrderByDescending(t => t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .ToListAsync();

        var runningBalance = account.Balance;

        foreach (var transaction in transactions)
        {
            var effect = GetAccountBalanceEffect(
                transaction,
                account.Id);

            if (effect == AccountBalanceEffect.None)
            {
                continue;
            }

            var appliedAmount =
                GetAppliedAmountForAccount(
                    transaction,
                    account);

            var balanceBefore = effect switch
            {
                AccountBalanceEffect.Outflow =>
                    runningBalance + appliedAmount,

                AccountBalanceEffect.Inflow =>
                    runningBalance - appliedAmount,

                _ => runningBalance
            };

            if (GetSnapshotAccountId(transaction) ==
                account.Id)
            {
                transaction.BalanceAfter =
                    runningBalance;

                transaction.BalanceBefore =
                    balanceBefore;
            }

            runningBalance = balanceBefore;
        }
    }

    #endregion


    #region Create, update, delete and transfer

    public async Task<Transaction> CreateTransactionAsync(
        TransactionRequest request,
        int userId)
    {
        EnsureNormalTransactionType(request.Type);

        if (request.Amount <= 0)
        {
            throw new ArgumentException(
                "Số tiền phải lớn hơn 0.",
                nameof(request.Amount));
        }

        var category = await GetValidUserCategoryAsync(
            request.UserCategoryId,
            userId,
            request.Type);

        var transactionDate =
            NormalizeTransactionDate(
                request.TransactionDate);

        var transactionCurrency =
            NormalizeCurrency(request.Currency);

        var forecastTreatment =
            ResolveForecastTreatment(
                request.Type,
                request.ForecastTreatment);

        var imageUrls = request.ImageUrls?
            .Where(url =>
                !string.IsNullOrWhiteSpace(url))
            .Select(url => url.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToList() ?? [];

        if (imageUrls.Any(url => url.Length > 500))
        {
            throw new ArgumentException(
                "Đường dẫn ảnh không được vượt quá 500 ký tự.");
        }

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        Transaction transaction;

        try
        {
            var account =
                await GetOwnedActiveAccountForUpdateAsync(
                    request.AccountId,
                    userId);

            var appliedAmount =
                await ConvertIfNeededAsync(
                    request.Amount,
                    transactionCurrency,
                    account.Currency);

            var balanceBefore =
                account.Balance;

            if (request.Type ==
                TransactionType.Expense)
            {
                if (account.Balance <
                    appliedAmount)
                {
                    throw new InvalidOperationException(
                        "Số dư tài khoản không đủ.");
                }

                account.Balance -=
                    appliedAmount;
            }
            else
            {
                account.Balance +=
                    appliedAmount;
            }

            var sameCurrency =
                string.Equals(
                    transactionCurrency,
                    account.Currency,
                    StringComparison.OrdinalIgnoreCase);

            transaction = new Transaction
            {
                UserId = userId,
                Type = request.Type,

                Amount = request.Amount,
                Currency = transactionCurrency,

                ConvertedCurrency = sameCurrency
                    ? null
                    : account.Currency,

                ConvertedAmount = sameCurrency
                    ? null
                    : appliedAmount,

                FromAccountId =
                    request.Type ==
                    TransactionType.Expense
                        ? account.Id
                        : null,

                ToAccountId =
                    request.Type ==
                    TransactionType.Income
                        ? account.Id
                        : null,

                UserCategoryId =
                    category.Id,

                LoanId = null,

                Note =
                    request.Note?.Trim() ??
                    string.Empty,

                TransactionDate =
                    transactionDate,

                ForecastTreatment =
                    forecastTreatment,

                BalanceBefore =
                    balanceBefore,

                BalanceAfter =
                    account.Balance
            };

            _context.Transactions.Add(
                transaction);

            await _context.SaveChangesAsync();

            if (imageUrls.Count > 0)
            {
                var images =
                    imageUrls.Select(url =>
                        new TransactionImage
                        {
                            TransactionId =
                                transaction.Id,

                            ImageUrl = url,

                            CreatedAt =
                                DateTime.UtcNow
                        });

                _context.TransactionImages
                    .AddRange(images);

                await _context.SaveChangesAsync();
            }

            await RebuildAccountBalanceSnapshotsAsync(
                account,
                userId);

            await _context.SaveChangesAsync();

            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }

        await CheckBudgetAfterCommitAsync(
            transaction.UserId,
            transaction.UserCategoryId,
            transaction.TransactionDate,
            transaction.Type);

        return transaction;
    }

    public async Task<Transaction> UpdateTransactionAsync(
        int id,
        TransactionRequest request,
        int userId)
    {
        EnsureNormalTransactionType(request.Type);

        if (request.Amount <= 0)
        {
            throw new ArgumentException(
                "Số tiền phải lớn hơn 0.",
                nameof(request.Amount));
        }

        var newTransactionDate =
            NormalizeTransactionDate(
                request.TransactionDate);

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        Transaction transaction;
        TransactionSnapshot oldSnapshot;

        try
        {
            transaction =
                await GetOwnedTransactionForUpdateAsync(
                    id,
                    userId,
                    loadImages: true);

            if (transaction.LoanId != null)
            {
                throw new InvalidOperationException(
                    "Không được cập nhật giao dịch thuộc khoản vay tại TransactionService.");
            }

            EnsureNormalTransactionType(
                transaction.Type);

            if (request.Type !=
                transaction.Type)
            {
                throw new InvalidOperationException(
                    "Không được thay đổi loại giao dịch.");
            }

            var accountId =
                transaction.FromAccountId ??
                transaction.ToAccountId
                ?? throw new InvalidOperationException(
                    "Giao dịch không có tài khoản hợp lệ.");

            if (request.AccountId !=
                accountId)
            {
                throw new InvalidOperationException(
                    "Không được thay đổi tài khoản của giao dịch.");
            }

            var oldCurrency =
                NormalizeCurrency(
                    transaction.Currency);

            if (!string.IsNullOrWhiteSpace(
                    request.Currency))
            {
                var requestedCurrency =
                    NormalizeCurrency(
                        request.Currency);

                if (!string.Equals(
                        oldCurrency,
                        requestedCurrency,
                        StringComparison.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException(
                        "Không được thay đổi đơn vị tiền tệ của giao dịch.");
                }
            }

            var category =
                await GetValidUserCategoryAsync(
                    request.UserCategoryId,
                    userId,
                    transaction.Type,
                    allowArchivedCategoryId:
                        transaction.UserCategoryId);

            var newForecastTreatment =
                ResolveForecastTreatment(
                    transaction.Type,
                    request.ForecastTreatment,
                    transaction.ForecastTreatment);

            oldSnapshot =
                new TransactionSnapshot
                {
                    Type =
                        transaction.Type,

                    UserCategoryId =
                        transaction.UserCategoryId,

                    TransactionDate =
                        transaction.TransactionDate
                };

            var account =
                await GetOwnedAccountForUpdateAsync(
                    accountId,
                    userId);

            var amountChanged =
                transaction.Amount !=
                request.Amount;

            var dateChanged =
                transaction.TransactionDate !=
                newTransactionDate;

            if (amountChanged)
            {
                var oldAppliedAmount =
                    GetAppliedAmountForAccount(
                        transaction,
                        account);

                if (transaction.Type ==
                    TransactionType.Expense)
                {
                    account.Balance +=
                        oldAppliedAmount;
                }
                else
                {
                    if (account.Balance <
                        oldAppliedAmount)
                    {
                        throw new InvalidOperationException(
                            "Số dư hiện tại không đủ để hoàn tác giao dịch thu.");
                    }

                    account.Balance -=
                        oldAppliedAmount;
                }

                var newAppliedAmount =
                    GetAppliedAmountByStoredRate(
                        transaction,
                        request.Amount,
                        account);

                if (transaction.Type ==
                    TransactionType.Expense)
                {
                    if (account.Balance <
                        newAppliedAmount)
                    {
                        throw new InvalidOperationException(
                            "Số dư tài khoản không đủ.");
                    }

                    account.Balance -=
                        newAppliedAmount;
                }
                else
                {
                    account.Balance +=
                        newAppliedAmount;
                }

                var sameCurrency =
                    string.Equals(
                        oldCurrency,
                        account.Currency,
                        StringComparison.OrdinalIgnoreCase);

                transaction.ConvertedCurrency =
                    sameCurrency
                        ? null
                        : account.Currency;

                transaction.ConvertedAmount =
                    sameCurrency
                        ? null
                        : newAppliedAmount;
            }

            transaction.Amount =
                request.Amount;

            transaction.Currency =
                oldCurrency;

            transaction.UserCategoryId =
                category.Id;

            transaction.Note =
                request.Note?.Trim() ??
                string.Empty;

            transaction.TransactionDate =
                newTransactionDate;

            transaction.ForecastTreatment =
                newForecastTreatment;

            UpdateTransactionImages(
                transaction,
                request.ImageUrls);

            // Lưu trước để việc sắp xếp lại theo ngày mới được phản ánh
            // trong truy vấn rebuild snapshot.
            await _context.SaveChangesAsync();

            if (amountChanged ||
                dateChanged)
            {
                await RebuildAccountBalanceSnapshotsAsync(
                    account,
                    userId);

                await _context.SaveChangesAsync();
            }

            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }

        await CheckBudgetAfterCommitAsync(
            userId,
            oldSnapshot.UserCategoryId,
            oldSnapshot.TransactionDate,
            oldSnapshot.Type);

        var sameBudgetScope =
            oldSnapshot.Type ==
                transaction.Type &&
            oldSnapshot.UserCategoryId ==
                transaction.UserCategoryId &&
            GetVietnamDate(
                oldSnapshot.TransactionDate) ==
            GetVietnamDate(
                transaction.TransactionDate);

        if (!sameBudgetScope)
        {
            await CheckBudgetAfterCommitAsync(
                userId,
                transaction.UserCategoryId,
                transaction.TransactionDate,
                transaction.Type);
        }

        return transaction;
    }

    public async Task DeleteTransactionAsync(
        int id,
        int userId)
    {
        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        TransactionSnapshot snapshot;

        try
        {
            var transaction =
                await GetOwnedTransactionForUpdateAsync(
                    id,
                    userId,
                    loadImages: false);

            if (transaction.LoanId != null)
            {
                throw new InvalidOperationException(
                    "Không được xóa giao dịch thuộc khoản vay tại TransactionService.");
            }

            EnsureNormalTransactionType(
                transaction.Type);

            snapshot =
                new TransactionSnapshot
                {
                    Type =
                        transaction.Type,

                    UserCategoryId =
                        transaction.UserCategoryId,

                    TransactionDate =
                        transaction.TransactionDate
                };

            var accountId =
                transaction.FromAccountId ??
                transaction.ToAccountId
                ?? throw new InvalidOperationException(
                    "Giao dịch không có tài khoản hợp lệ.");

            var account =
                await GetOwnedAccountForUpdateAsync(
                    accountId,
                    userId);

            var appliedAmount =
                GetAppliedAmountForAccount(
                    transaction,
                    account);

            if (transaction.Type ==
                TransactionType.Expense)
            {
                account.Balance +=
                    appliedAmount;
            }
            else
            {
                if (account.Balance <
                    appliedAmount)
                {
                    throw new InvalidOperationException(
                        "Số dư hiện tại không đủ để hoàn tác giao dịch thu.");
                }

                account.Balance -=
                    appliedAmount;
            }

            _context.Transactions.Remove(
                transaction);

            await _context.SaveChangesAsync();

            await RebuildAccountBalanceSnapshotsAsync(
                account,
                userId);

            await _context.SaveChangesAsync();

            await dbTransaction.CommitAsync();
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }

        await CheckBudgetAfterCommitAsync(
            userId,
            snapshot.UserCategoryId,
            snapshot.TransactionDate,
            snapshot.Type);
    }

    public async Task<Transaction> TransferAsync(
        TransferRequest request,
        int userId)
    {
        if (request.Amount <= 0)
        {
            throw new ArgumentException(
                "Số tiền chuyển phải lớn hơn 0.",
                nameof(request.Amount));
        }

        if (request.FromAccountId ==
            request.ToAccountId)
        {
            throw new ArgumentException(
                "Tài khoản chuyển và nhận không được trùng nhau.");
        }

        await using var dbTransaction =
            await _context.Database.BeginTransactionAsync();

        try
        {
            // Khóa theo thứ tự cố định để giảm nguy cơ deadlock.
            var firstAccountId =
                Math.Min(
                    request.FromAccountId,
                    request.ToAccountId);

            var secondAccountId =
                Math.Max(
                    request.FromAccountId,
                    request.ToAccountId);

            var firstAccount =
                await GetOwnedActiveAccountForUpdateAsync(
                    firstAccountId,
                    userId);

            var secondAccount =
                await GetOwnedActiveAccountForUpdateAsync(
                    secondAccountId,
                    userId);

            var fromAccount =
                firstAccount.Id ==
                request.FromAccountId
                    ? firstAccount
                    : secondAccount;

            var toAccount =
                firstAccount.Id ==
                request.ToAccountId
                    ? firstAccount
                    : secondAccount;

            if (fromAccount.Balance <
                request.Amount)
            {
                throw new InvalidOperationException(
                    "Số dư không đủ để chuyển.");
            }

            var toAmount =
                await ConvertIfNeededAsync(
                    request.Amount,
                    fromAccount.Currency,
                    toAccount.Currency);

            var balanceBefore =
                fromAccount.Balance;

            fromAccount.Balance -=
                request.Amount;

            toAccount.Balance +=
                toAmount;

            var sameCurrency =
                string.Equals(
                    fromAccount.Currency,
                    toAccount.Currency,
                    StringComparison.OrdinalIgnoreCase);

            var transaction =
                new Transaction
                {
                    UserId = userId,
                    Type =
                        TransactionType.Transfer,

                    Amount =
                        request.Amount,

                    Currency =
                        fromAccount.Currency,

                    ConvertedCurrency =
                        sameCurrency
                            ? null
                            : toAccount.Currency,

                    ConvertedAmount =
                        sameCurrency
                            ? null
                            : toAmount,

                    ForecastTreatment =
                        ForecastTreatment.Normal,

                    FromAccountId =
                        fromAccount.Id,

                    ToAccountId =
                        toAccount.Id,

                    TransactionDate =
                        DateTime.UtcNow,

                    BalanceBefore =
                        balanceBefore,

                    BalanceAfter =
                        fromAccount.Balance,

                    Note =
                        request.Note?.Trim() ??
                        string.Empty
                };

            _context.Transactions.Add(
                transaction);

            await _context.SaveChangesAsync();

            await RebuildAccountBalanceSnapshotsAsync(
                fromAccount,
                userId);

            await RebuildAccountBalanceSnapshotsAsync(
                toAccount,
                userId);

            await _context.SaveChangesAsync();

            await dbTransaction.CommitAsync();

            return transaction;
        }
        catch
        {
            await dbTransaction.RollbackAsync();
            throw;
        }
    }

    #endregion


    #region Read and history

    public async Task<Transaction?> GetTransactionByIdAsync(
        int id,
        int userId)
    {
        return await _context.Transactions
            .AsNoTracking()
            .Include(t => t.UserCategory)
                .ThenInclude(c => c!.ParentCategory)
            .Include(t => t.FromAccount)
            .Include(t => t.ToAccount)
            .Include(t => t.Loan)
            .Include(t => t.TransactionImages)
            .FirstOrDefaultAsync(t =>
                t.Id == id &&
                t.UserId == userId);
    }

    public async Task<PagedResult<TransactionResponse>> GetHistoryAsync(
        int userId,
        int? accountId,
        TransactionType? type,
        int? categoryId,
        DateTime? fromDate,
        DateTime? toDate,
        string? searchQuery,
        bool? isIn,
        int page,
        int pageSize)
    {
        if (page < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(page),
                "Trang phải lớn hơn hoặc bằng 1.");
        }

        if (pageSize < 1 ||
            pageSize > 100)
        {
            throw new ArgumentOutOfRangeException(
                nameof(pageSize),
                "Số phần tử mỗi trang phải từ 1 đến 100.");
        }

        var query = _context.Transactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (accountId.HasValue)
        {
            query = query.Where(t =>
                t.FromAccountId == accountId.Value ||
                t.ToAccountId == accountId.Value);
        }

        if (categoryId.HasValue &&
            categoryId.Value > 0)
        {
            var categoryScopeIds =
                await GetCategoryScopeIdsAsync(
                    categoryId.Value,
                    userId);

            query = query.Where(t =>
                t.UserCategoryId.HasValue &&
                categoryScopeIds.Contains(
                    t.UserCategoryId.Value));
        }

        if (fromDate.HasValue)
        {
            var fromUtc =
                ConvertVietnamLocalToUtc(
                    fromDate.Value);

            query = query.Where(t =>
                t.TransactionDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc =
                ConvertVietnamLocalToUtc(
                    toDate.Value.Date.AddDays(1));

            query = query.Where(t =>
                t.TransactionDate < toExclusiveUtc);
        }

        if (type.HasValue)
        {
            if (type.Value is not (
                TransactionType.Borrow or
                TransactionType.Lend or
                TransactionType.Transfer or
                TransactionType.Expense or
                TransactionType.Income))
            {
                throw new ArgumentException(
                    "Filter type không hợp lệ.",
                    nameof(type));
            }

            query = query.Where(t =>
                t.Type == type.Value);
        }

        if (!string.IsNullOrWhiteSpace(
                searchQuery))
        {
            var normalizedSearch =
                searchQuery.Trim();

            query = query.Where(t =>
                EF.Functions.ILike(
                    t.Note,
                    $"%{normalizedSearch}%"));
        }

        if (isIn.HasValue)
        {
            if (accountId.HasValue)
            {
                query = isIn.Value
                    ? query.Where(t =>
                        t.ToAccountId ==
                        accountId.Value)
                    : query.Where(t =>
                        t.FromAccountId ==
                        accountId.Value);
            }
            else if (isIn.Value)
            {
                query = query.Where(t =>
                    t.Type ==
                        TransactionType.Income ||
                    t.Type ==
                        TransactionType.Borrow);
            }
            else
            {
                // Giữ nguyên hành vi cũ:
                // transfer được xem là dòng tiền ra khi không chọn account.
                query = query.Where(t =>
                    t.Type ==
                        TransactionType.Expense ||
                    t.Type ==
                        TransactionType.Lend ||
                    t.Type ==
                        TransactionType.Transfer);
            }
        }

        var totalCount =
            await query.CountAsync();

        var items = await query
            .OrderByDescending(t =>
                t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t =>
                new TransactionResponse
                {
                    Id = t.Id,
                    Amount = t.Amount,
                    Currency = t.Currency,
                    Type = t.Type,

                    ForecastTreatment =
                        t.ForecastTreatment,

                    TransactionDate =
                        t.TransactionDate,

                    ImageUrls =
                        t.TransactionImages
                            .Select(i => i.ImageUrl)
                            .ToList(),

                    Note = t.Note,

                    UserCategoryId =
                        t.UserCategoryId,

                    CategoryName =
                        t.UserCategory != null
                            ? t.UserCategory.Name
                            : "Chưa phân loại",

                    CategoryIcon =
                        t.UserCategory != null
                            ? t.UserCategory.Icon
                            : "tag",

                    CategoryColor =
                        t.UserCategory != null
                            ? t.UserCategory.Color
                            : "#CBD5E1",

                    FromAccountId =
                        t.FromAccountId,

                    ToAccountId =
                        t.ToAccountId,

                    AccountName =
                        t.Type ==
                        TransactionType.Transfer
                            ? t.FromAccount != null &&
                              t.ToAccount != null
                                ? t.FromAccount.Name +
                                  " → " +
                                  t.ToAccount.Name
                                : "Tài khoản không xác định"
                            : t.FromAccount != null
                                ? t.FromAccount.Name
                                : t.ToAccount != null
                                    ? t.ToAccount.Name
                                    : "Không xác định",

                    Loan = t.Loan != null
                        ? new LoanDto
                        {
                            Id = t.Loan.Id,

                            CounterPartyName =
                                t.Loan.CounterPartyName,

                            PrincipalAmount =
                                t.Loan.PrincipalAmount,

                            RemainingPrincipalAmount =
                                t.Loan.RemainingPrincipalAmount,

                            InterestRate =
                                t.Loan.InterestRate,

                            StartDate =
                                t.Loan.StartDate,

                            DueDate =
                                t.Loan.DueDate,

                            IsLending =
                                t.Loan.IsLending,

                            Status =
                                t.Loan.Status,

                            RepaymentMethod =
                                t.Loan.RepaymentMethod,

                            CounterPartyType =
                                t.Loan.CounterPartyType
                        }
                        : null
                })
            .ToListAsync();

        return new PagedResult<TransactionResponse>
        {
            Items = items,
            TotalCount = totalCount,
            Page = page,
            PageSize = pageSize
        };
    }

    public async Task<List<TransactionResponse>>
        GetTransactionsForExportAsync(
            int userId,
            int? accountId,
            int? categoryId,
            DateTime? fromDate,
            DateTime? toDate)
    {
        var query = _context.Transactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (accountId.HasValue)
        {
            query = query.Where(t =>
                t.FromAccountId ==
                    accountId.Value ||
                t.ToAccountId ==
                    accountId.Value);
        }

        if (categoryId.HasValue &&
            categoryId.Value > 0)
        {
            var categoryScopeIds =
                await GetCategoryScopeIdsAsync(
                    categoryId.Value,
                    userId);

            query = query.Where(t =>
                t.UserCategoryId.HasValue &&
                categoryScopeIds.Contains(
                    t.UserCategoryId.Value));
        }

        if (fromDate.HasValue)
        {
            var fromUtc =
                ConvertVietnamLocalToUtc(
                    fromDate.Value);

            query = query.Where(t =>
                t.TransactionDate >= fromUtc);
        }

        if (toDate.HasValue)
        {
            var toExclusiveUtc =
                ConvertVietnamLocalToUtc(
                    toDate.Value.Date.AddDays(1));

            query = query.Where(t =>
                t.TransactionDate < toExclusiveUtc);
        }

        return await query
            .OrderByDescending(t =>
                t.TransactionDate)
            .ThenByDescending(t => t.Id)
            .Select(t =>
                new TransactionResponse
                {
                    Id = t.Id,
                    Amount = t.Amount,
                    Currency = t.Currency,
                    Type = t.Type,

                    ForecastTreatment =
                        t.ForecastTreatment,

                    TransactionDate =
                        t.TransactionDate,

                    ImageUrls =
                        t.TransactionImages
                            .Select(i => i.ImageUrl)
                            .ToList(),

                    Note = t.Note,

                    UserCategoryId =
                        t.UserCategoryId,

                    CategoryName =
                        t.UserCategory != null
                            ? t.UserCategory.Name
                            : "Chưa phân loại",

                    CategoryIcon =
                        t.UserCategory != null
                            ? t.UserCategory.Icon
                            : "tag",

                    CategoryColor =
                        t.UserCategory != null
                            ? t.UserCategory.Color
                            : "#CBD5E1",

                    FromAccountId =
                        t.FromAccountId,

                    ToAccountId =
                        t.ToAccountId,

                    AccountName =
                        t.Type ==
                        TransactionType.Transfer
                            ? t.FromAccount != null &&
                              t.ToAccount != null
                                ? t.FromAccount.Name +
                                  " → " +
                                  t.ToAccount.Name
                                : "Tài khoản không xác định"
                            : t.FromAccount != null
                                ? t.FromAccount.Name
                                : t.ToAccount != null
                                    ? t.ToAccount.Name
                                    : "Không xác định",

                    Loan = t.Loan != null
                        ? new LoanDto
                        {
                            Id = t.Loan.Id,

                            CounterPartyName =
                                t.Loan.CounterPartyName,

                            PrincipalAmount =
                                t.Loan.PrincipalAmount,

                            RemainingPrincipalAmount =
                                t.Loan.RemainingPrincipalAmount,

                            InterestRate =
                                t.Loan.InterestRate,

                            StartDate =
                                t.Loan.StartDate,

                            DueDate =
                                t.Loan.DueDate,

                            IsLending =
                                t.Loan.IsLending,

                            Status =
                                t.Loan.Status,

                            RepaymentMethod =
                                t.Loan.RepaymentMethod,

                            CounterPartyType =
                                t.Loan.CounterPartyType
                        }
                        : null
                })
            .ToListAsync();
    }

    #endregion

    #region Excel export

    public async Task<byte[]> ExportTransactionsToExcelAsync(
        int userId,
        int? accountId,
        int? categoryId,
        DateTime? fromDate,
        DateTime? toDate)
    {
        var data =
            await GetTransactionsForExportAsync(
                userId,
                accountId,
                categoryId,
                fromDate,
                toDate);

        if (data.Count == 0)
        {
            throw new InvalidOperationException(
                "Không có giao dịch nào phù hợp với bộ lọc để xuất file.");
        }

        using var workbook =
            new XLWorkbook();

        var worksheet =
            workbook.Worksheets.Add(
                "Transactions");

        worksheet.Cell(1, 1).Value =
            "Date";

        worksheet.Cell(1, 2).Value =
            "Type";

        worksheet.Cell(1, 3).Value =
            "Category";

        worksheet.Cell(1, 4).Value =
            "Account";

        worksheet.Cell(1, 5).Value =
            "Amount";

        worksheet.Cell(1, 6).Value =
            "Note";

        worksheet.Cell(1, 7).Value =
            "Forecast Treatment";

        for (var index = 0;
             index < data.Count;
             index++)
        {
            var row = index + 2;
            var item = data[index];

            worksheet.Cell(row, 1).Value =
                ConvertUtcToVietnamTime(
                    item.TransactionDate);

            worksheet.Cell(row, 1)
                .Style.DateFormat.Format =
                    "dd/MM/yyyy HH:mm";

            worksheet.Cell(row, 2).Value =
                item.Type switch
                {
                    TransactionType.Income =>
                        "Thu nhập",

                    TransactionType.Expense =>
                        "Chi tiêu",

                    TransactionType.Transfer =>
                        "Chuyển khoản",

                    TransactionType.Borrow =>
                        "Đi vay",

                    TransactionType.Lend =>
                        "Cho vay",

                    _ => item.Type.ToString()
                };

            worksheet.Cell(row, 3).Value =
                item.CategoryName;

            worksheet.Cell(row, 4).Value =
                item.AccountName;

            worksheet.Cell(row, 5).Value =
                (double)item.Amount;

            worksheet.Cell(row, 5)
                .Style.NumberFormat.Format =
                    "#,##0.00";

            worksheet.Cell(row, 6).Value =
                item.Note;

            worksheet.Cell(row, 7).Value =
                item.Type !=
                TransactionType.Expense
                    ? "Không áp dụng"
                    : item.ForecastTreatment switch
                    {
                        ForecastTreatment.Normal =>
                            "Chi tiêu thông thường",

                        ForecastTreatment.RecurringKnown =>
                            "Khoản định kỳ đã biết",

                        ForecastTreatment.Exceptional =>
                            "Chi tiêu bất thường",

                        _ => "Không xác định"
                    };
        }

        var headerRange =
            worksheet.Range(
                1,
                1,
                1,
                7);

        headerRange.Style.Font.Bold =
            true;

        worksheet.Columns()
            .AdjustToContents();

        using var stream =
            new MemoryStream();

        workbook.SaveAs(stream);

        return stream.ToArray();
    }

    #endregion


    #region Private helpers

    private void UpdateTransactionImages(
        Transaction transaction,
        List<string>? requestedImageUrls)
    {
        if (requestedImageUrls == null)
        {
            return;
        }

        var requestedUrls =
            requestedImageUrls
                .Where(url =>
                    !string.IsNullOrWhiteSpace(url))
                .Select(url => url.Trim())
                .Distinct(StringComparer.Ordinal)
                .ToList();

        if (requestedUrls.Any(url =>
                url.Length > 500))
        {
            throw new ArgumentException(
                "Đường dẫn ảnh không được vượt quá 500 ký tự.");
        }

        var existingImages =
            transaction.TransactionImages
                ?.ToList() ?? [];

        var imagesToRemove =
            existingImages
                .Where(image =>
                    !requestedUrls.Contains(
                        image.ImageUrl,
                        StringComparer.Ordinal))
                .ToList();

        var existingUrls =
            existingImages
                .Select(image => image.ImageUrl)
                .ToHashSet(
                    StringComparer.Ordinal);

        var imagesToAdd =
            requestedUrls
                .Where(url =>
                    !existingUrls.Contains(url))
                .Select(url =>
                    new TransactionImage
                    {
                        TransactionId =
                            transaction.Id,

                        ImageUrl = url,

                        CreatedAt =
                            DateTime.UtcNow
                    })
                .ToList();

        if (imagesToRemove.Count > 0)
        {
            _context.TransactionImages
                .RemoveRange(imagesToRemove);
        }

        if (imagesToAdd.Count > 0)
        {
            _context.TransactionImages
                .AddRange(imagesToAdd);
        }
    }

    /// <summary>
    /// Category chỉ có tối đa hai cấp cha-con.
    /// Nếu chọn cha thì lấy toàn bộ con; nếu chọn category lá thì lấy chính nó.
    /// </summary>
    private async Task<List<int>> GetCategoryScopeIdsAsync(
        int categoryId,
        int userId)
    {
        var category =
            await _context.UserCategories
                .AsNoTracking()
                .FirstOrDefaultAsync(c =>
                    c.Id == categoryId &&
                    c.UserId == userId);

        if (category == null)
        {
            throw new KeyNotFoundException(
                "Danh mục không tồn tại.");
        }

        // Category con hoặc category gốc không có con:
        // phạm vi chỉ là chính category đó.
        if (category.ParentCategoryId.HasValue)
        {
            return [categoryId];
        }

        var childIds =
            await _context.UserCategories
                .AsNoTracking()
                .Where(c =>
                    c.ParentCategoryId ==
                        categoryId &&
                    c.UserId == userId)
                .Select(c => c.Id)
                .ToListAsync();

        return childIds.Count == 0
            ? [categoryId]
            : childIds;
    }

    private async Task CheckBudgetAfterCommitAsync(
        int userId,
        int? userCategoryId,
        DateTime transactionDate,
        TransactionType transactionType)
    {
        if (transactionType !=
                TransactionType.Expense ||
            !userCategoryId.HasValue)
        {
            return;
        }

        try
        {
            await _budgetService
                .CheckBudgetAlertAsync(
                    userId,
                    userCategoryId.Value,
                    transactionDate);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(
                exception,
                "Không thể kiểm tra cảnh báo ngân sách cho UserCategory {UserCategoryId}.",
                userCategoryId);
        }
    }

    private sealed class TransactionSnapshot
    {
        public TransactionType Type { get; init; }

        public int? UserCategoryId { get; init; }

        public DateTime TransactionDate { get; init; }
    }

    #endregion
}