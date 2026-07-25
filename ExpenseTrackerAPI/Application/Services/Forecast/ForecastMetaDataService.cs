using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class ForecastMetadataService : IForecastMetadataService
{
    private readonly AppDbContext _context;

    public ForecastMetadataService(AppDbContext context)
    {
        _context = context;
    }

    public async Task UpdateCategoryPriorityAsync(
        int userId,
        int categoryId,
        SpendingPriority priority,
        bool applyToChildren,
        CancellationToken cancellationToken = default)
    {
        if (!Enum.IsDefined(priority))
            throw new ArgumentOutOfRangeException(nameof(priority));

        var category = await _context.UserCategories
            .FirstOrDefaultAsync(
                x => x.Id == categoryId && x.UserId == userId,
                cancellationToken)
            ?? throw new KeyNotFoundException(
                "Danh mục không tồn tại hoặc không thuộc người dùng.");

        category.SpendingPriority = priority;

        if (applyToChildren && category.ParentCategoryId == null)
        {
            var children = await _context.UserCategories
                .Where(x =>
                    x.UserId == userId &&
                    x.ParentCategoryId == category.Id)
                .ToListAsync(cancellationToken);

            foreach (var child in children)
                child.SpendingPriority = priority;
        }

        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task UpdateTransactionTreatmentAsync(
        int userId,
        int transactionId,
        ForecastTreatment treatment,
        CancellationToken cancellationToken = default)
    {
        if (!Enum.IsDefined(treatment))
            throw new ArgumentOutOfRangeException(nameof(treatment));

        var transaction = await _context.Transactions
            .FirstOrDefaultAsync(
                x => x.Id == transactionId && x.UserId == userId,
                cancellationToken)
            ?? throw new KeyNotFoundException(
                "Giao dịch không tồn tại hoặc không thuộc người dùng.");

        if (transaction.Type != TransactionType.Expense)
            throw new InvalidOperationException(
                "Chỉ giao dịch chi tiêu mới được cấu hình cách xử lý dự báo.");

        if (transaction.LoanId != null)
            throw new InvalidOperationException(
                "Giao dịch thuộc khoản vay được loại khỏi tập huấn luyện tự động.");

        transaction.ForecastTreatment = treatment;
        await _context.SaveChangesAsync(cancellationToken);
    }
}