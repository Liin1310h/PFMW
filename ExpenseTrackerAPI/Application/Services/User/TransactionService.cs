using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public partial class TransactionService : ITransactionService
{
    private readonly AppDbContext _context;
    private readonly ICurrencyService _currencyService;
    private readonly IBudgetService _budgetService;
    private readonly ILogger<TransactionService> _logger;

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

    private static DateTime NormalizeTransactionDate(DateTime? date)
    {
        return date.HasValue
            ? VietnamTime.ToUtc(date.Value)
            : DateTime.UtcNow;
    }

    private static DateTime ConvertVietnamLocalToUtc(DateTime date)
    {
        return VietnamTime.ToUtc(
            DateTime.SpecifyKind(date, DateTimeKind.Unspecified));
    }

    private static DateTime ConvertUtcToVietnamTime(DateTime date)
    {
        return VietnamTime.FromUtc(date);
    }

    private static DateOnly GetVietnamDate(DateTime date)
    {
        return VietnamTime.ToDate(date);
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
        var account = await AccountLedger.LockOwnedAccountAsync(
            _context,
            accountId,
            userId);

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

        if (!AccountLedger.HasStoredConvertedAmount(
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

            await AccountLedger.RebuildSnapshotsAsync(
                _context,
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
                    AccountLedger.GetAppliedAmount(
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
                await AccountLedger.RebuildSnapshotsAsync(
                    _context,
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
                AccountLedger.GetAppliedAmount(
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

            await AccountLedger.RebuildSnapshotsAsync(
                _context,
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

            await AccountLedger.RebuildSnapshotsAsync(
                _context,
                fromAccount,
                userId);

            await AccountLedger.RebuildSnapshotsAsync(
                _context,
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