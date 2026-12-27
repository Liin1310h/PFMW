using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Thao tác số dư dùng chung cho mọi service làm thay đổi Account.Balance.
/// </summary>
public static class AccountLedger
{
    /// <summary>
    /// Khóa dòng tài khoản bằng PostgreSQL FOR UPDATE.
    /// Phải được gọi sau khi database transaction đã bắt đầu.
    /// Trả null nếu tài khoản không tồn tại hoặc không thuộc người dùng.
    /// </summary>
    public static Task<Account?> LockOwnedAccountAsync(
        AppDbContext context,
        int accountId,
        int userId)
    {
        return context.Accounts
            .FromSqlInterpolated($"""
                SELECT *
                FROM "Accounts"
                WHERE "Id" = {accountId}
                  AND "UserId" = {userId}
                FOR UPDATE
                """)
            .SingleOrDefaultAsync();
    }

    /// <summary>
    /// Số tiền giao dịch đã thực sự áp vào tài khoản,
    /// tính theo tiền tệ của tài khoản.
    /// </summary>
    public static decimal GetAppliedAmount(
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

        if (HasStoredConvertedAmount(transaction, account))
        {
            return transaction.ConvertedAmount!.Value;
        }

        throw new InvalidOperationException(
            $"Không tìm thấy số tiền quy đổi đã lưu của giao dịch {transaction.Id} " +
            $"cho tài khoản {account.Id}.");
    }

    public static bool HasStoredConvertedAmount(
        Transaction transaction,
        Account account)
    {
        if (!transaction.ConvertedAmount.HasValue)
        {
            return false;
        }

        // Hỗ trợ dữ liệu cũ có ConvertedAmount nhưng chưa lưu ConvertedCurrency.
        return string.IsNullOrWhiteSpace(transaction.ConvertedCurrency) ||
               string.Equals(
                   transaction.ConvertedCurrency,
                   account.Currency,
                   StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Tái dựng BalanceBefore/BalanceAfter theo thứ tự thời gian, đi ngược từ
    /// số dư hiện tại. Phải lưu các thay đổi giao dịch trước khi gọi.
    /// Có tính cả transfer vào tài khoản đích để các snapshot sau đó không sai.
    /// </summary>
    public static async Task RebuildSnapshotsAsync(
        AppDbContext context,
        Account account,
        int userId)
    {
        var transactions = await context.Transactions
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
            var isFrom = transaction.FromAccountId == account.Id;
            var isTo = transaction.ToAccountId == account.Id;

            // Không làm thay đổi số dư của tài khoản này.
            if (isFrom == isTo)
            {
                continue;
            }

            var appliedAmount = GetAppliedAmount(transaction, account);

            var balanceBefore = isFrom
                ? runningBalance + appliedAmount
                : runningBalance - appliedAmount;

            // Transaction chỉ có một cặp BalanceBefore/BalanceAfter.
            // Với transfer, cặp này đại diện cho tài khoản nguồn.
            var snapshotAccountId =
                transaction.FromAccountId ?? transaction.ToAccountId;

            if (snapshotAccountId == account.Id)
            {
                transaction.BalanceAfter = runningBalance;
                transaction.BalanceBefore = balanceBefore;
            }

            runningBalance = balanceBefore;
        }
    }
}
