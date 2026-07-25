using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class RecurringTransactionService : IRecurringTransactionService
{
    private readonly AppDbContext _context;

    public RecurringTransactionService(
        AppDbContext context)
    {
        _context = context;
    }

    public async Task<IReadOnlyList<RecurringTransactionDto>>
        GetAllAsync(
            int userId,
            bool includeInactive,
            CancellationToken cancellationToken = default)
    {
        var rows = await _context.RecurringTransactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                (includeInactive || x.IsActive))
            .Select(x => new RecurringRow
            {
                Id = x.Id,
                Name = x.Name,
                Amount = x.Amount,
                Currency = x.Currency,
                Frequency = x.Frequency,
                Interval = x.Interval,
                StartDate = x.StartDate,
                NextOccurrenceDate = x.NextOccurrenceDate,
                EndDate = x.EndDate,
                AccountId = x.AccountId,
                AccountName = x.Account.Name,
                UserCategoryId = x.UserCategoryId,
                CategoryName = x.UserCategory.Name,
                Note = x.Note,
                IsActive = x.IsActive,
                IsReminderEnabled = x.IsReminderEnabled,
                CreatedAt = x.CreatedAt,
                UpdatedAt = x.UpdatedAt
            })
            .OrderBy(x => x.NextOccurrenceDate)
            .ThenBy(x => x.Name)
            .ToListAsync(cancellationToken);

        var today = GetVietnamToday();

        return rows
            .Select(x => MapDto(x, today))
            .ToList();
    }

    public async Task<RecurringTransactionDto> GetByIdAsync(
        int userId,
        int recurringTransactionId,
        CancellationToken cancellationToken = default)
    {
        var row = await GetRowAsync(
            userId,
            recurringTransactionId,
            cancellationToken);

        return MapDto(
            row,
            GetVietnamToday());
    }

    public async Task<RecurringTransactionDto> CreateAsync(
        int userId,
        CreateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default)
    {
        NormalizeRequest(request);

        await ValidateReferencesAsync(
            userId,
            request.AccountId,
            request.UserCategoryId,
            cancellationToken);

        var today = GetVietnamToday();

        var entity = new RecurringTransaction
        {
            UserId = userId,
            Name = request.Name,
            Amount = request.Amount,
            Currency = request.Currency,
            Frequency = request.Frequency,
            Interval = request.Interval,
            StartDate = request.StartDate,
            NextOccurrenceDate =
                RecurrenceCalculator.GetFirstOccurrenceOnOrAfter(
                    request.StartDate,
                    today,
                    request.Frequency,
                    request.Interval),
            EndDate = request.EndDate,
            AccountId = request.AccountId,
            UserCategoryId = request.UserCategoryId,
            Note = NormalizeOptionalText(request.Note),
            IsActive = request.IsActive,
            IsReminderEnabled = request.IsReminderEnabled,
            CreatedAt = DateTime.UtcNow
        };

        ValidateEndDateAgainstNextOccurrence(entity);

        _context.RecurringTransactions.Add(entity);
        await _context.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(
            userId,
            entity.Id,
            cancellationToken);
    }

    public async Task<RecurringTransactionDto> UpdateAsync(
        int userId,
        int recurringTransactionId,
        UpdateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default)
    {
        NormalizeRequest(request);

        var entity = await _context.RecurringTransactions
            .FirstOrDefaultAsync(
                x =>
                    x.Id == recurringTransactionId &&
                    x.UserId == userId,
                cancellationToken)
            ?? throw new KeyNotFoundException(
                "Không tìm thấy cấu hình giao dịch định kỳ.");

        await ValidateReferencesAsync(
            userId,
            request.AccountId,
            request.UserCategoryId,
            cancellationToken);

        entity.Name = request.Name;
        entity.Amount = request.Amount;
        entity.Currency = request.Currency;
        entity.Frequency = request.Frequency;
        entity.Interval = request.Interval;
        entity.StartDate = request.StartDate;
        entity.NextOccurrenceDate =
            RecurrenceCalculator.GetFirstOccurrenceOnOrAfter(
                request.StartDate,
                GetVietnamToday(),
                request.Frequency,
                request.Interval);
        entity.EndDate = request.EndDate;
        entity.AccountId = request.AccountId;
        entity.UserCategoryId = request.UserCategoryId;
        entity.Note = NormalizeOptionalText(request.Note);
        entity.IsActive = request.IsActive;
        entity.IsReminderEnabled = request.IsReminderEnabled;
        entity.UpdatedAt = DateTime.UtcNow;

        ValidateEndDateAgainstNextOccurrence(entity);

        await _context.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(
            userId,
            recurringTransactionId,
            cancellationToken);
    }

    public async Task SetActiveAsync(
        int userId,
        int recurringTransactionId,
        bool isActive,
        CancellationToken cancellationToken = default)
    {
        var entity = await _context.RecurringTransactions
            .FirstOrDefaultAsync(
                x =>
                    x.Id == recurringTransactionId &&
                    x.UserId == userId,
                cancellationToken)
            ?? throw new KeyNotFoundException(
                "Không tìm thấy cấu hình giao dịch định kỳ.");

        entity.IsActive = isActive;

        if (isActive)
        {
            entity.NextOccurrenceDate =
                RecurrenceCalculator.GetFirstOccurrenceOnOrAfter(
                    entity.StartDate,
                    GetVietnamToday(),
                    entity.Frequency,
                    entity.Interval);

            ValidateEndDateAgainstNextOccurrence(entity);
        }

        entity.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task DeleteAsync(
        int userId,
        int recurringTransactionId,
        CancellationToken cancellationToken = default)
    {
        var entity = await _context.RecurringTransactions
            .FirstOrDefaultAsync(
                x =>
                    x.Id == recurringTransactionId &&
                    x.UserId == userId,
                cancellationToken)
            ?? throw new KeyNotFoundException(
                "Không tìm thấy cấu hình giao dịch định kỳ.");

        _context.RecurringTransactions.Remove(entity);

        await _context.SaveChangesAsync(cancellationToken);
    }

    private async Task ValidateReferencesAsync(
        int userId,
        int accountId,
        int categoryId,
        CancellationToken cancellationToken)
    {
        var accountExists = await _context.Accounts
            .AnyAsync(
                x =>
                    x.Id == accountId &&
                    x.UserId == userId &&
                    !x.IsArchived,
                cancellationToken);

        if (!accountExists)
        {
            throw new ArgumentException(
                "Tài khoản không tồn tại, đã lưu trữ hoặc không thuộc người dùng.");
        }

        var category = await _context.UserCategories
            .AsNoTracking()
            .Where(x =>
                x.Id == categoryId &&
                x.UserId == userId &&
                !x.IsArchived)
            .Select(x => new
            {
                x.Type
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (category is null)
        {
            throw new ArgumentException(
                "Danh mục không tồn tại, đã lưu trữ hoặc không thuộc người dùng.");
        }

        if (category.Type != CategoryType.Expense)
        {
            throw new ArgumentException(
                "Giao dịch định kỳ dự báo phải sử dụng danh mục chi tiêu.");
        }
    }

    private async Task<RecurringRow> GetRowAsync(
        int userId,
        int recurringTransactionId,
        CancellationToken cancellationToken)
    {
        return await _context.RecurringTransactions
            .AsNoTracking()
            .Where(x =>
                x.Id == recurringTransactionId &&
                x.UserId == userId)
            .Select(x => new RecurringRow
            {
                Id = x.Id,
                Name = x.Name,
                Amount = x.Amount,
                Currency = x.Currency,
                Frequency = x.Frequency,
                Interval = x.Interval,
                StartDate = x.StartDate,
                NextOccurrenceDate = x.NextOccurrenceDate,
                EndDate = x.EndDate,
                AccountId = x.AccountId,
                AccountName = x.Account.Name,
                UserCategoryId = x.UserCategoryId,
                CategoryName = x.UserCategory.Name,
                Note = x.Note,
                IsActive = x.IsActive,
                IsReminderEnabled = x.IsReminderEnabled,
                CreatedAt = x.CreatedAt,
                UpdatedAt = x.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new KeyNotFoundException(
                "Không tìm thấy cấu hình giao dịch định kỳ.");
    }

    private static RecurringTransactionDto MapDto(
        RecurringRow row,
        DateOnly today)
    {
        var effectiveNext = row.IsActive
            ? RecurrenceCalculator.GetFirstOccurrenceOnOrAfter(
                row.StartDate,
                row.NextOccurrenceDate > today
                    ? row.NextOccurrenceDate
                    : today,
                row.Frequency,
                row.Interval)
            : row.NextOccurrenceDate;

        return new RecurringTransactionDto
        {
            Id = row.Id,
            Name = row.Name,
            Amount = row.Amount,
            Currency = row.Currency,
            Frequency = row.Frequency,
            Interval = row.Interval,
            StartDate = row.StartDate,
            NextOccurrenceDate = effectiveNext,
            EndDate = row.EndDate,
            AccountId = row.AccountId,
            AccountName = row.AccountName,
            UserCategoryId = row.UserCategoryId,
            CategoryName = row.CategoryName,
            Note = row.Note,
            IsActive = row.IsActive,
            IsReminderEnabled = row.IsReminderEnabled,
            CreatedAt = row.CreatedAt,
            UpdatedAt = row.UpdatedAt
        };
    }

    private static void NormalizeRequest(
        RecurringTransactionWriteRequest request)
    {
        request.Name = request.Name.Trim();
        request.Currency = request.Currency
            .Trim()
            .ToUpperInvariant();
    }

    private static string? NormalizeOptionalText(string? value)
    {
        return string.IsNullOrWhiteSpace(value)
            ? null
            : value.Trim();
    }

    private static void ValidateEndDateAgainstNextOccurrence(
        RecurringTransaction entity)
    {
        if (entity.IsActive &&
            entity.EndDate.HasValue &&
            entity.NextOccurrenceDate > entity.EndDate.Value)
        {
            throw new ArgumentException(
                "Lịch định kỳ đã kết thúc trước lần phát sinh tiếp theo.");
        }
    }

    private static DateOnly GetVietnamToday()
    {
        var zone = ResolveVietnamTimeZone();

        var local = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.UtcNow,
            zone);

        return DateOnly.FromDateTime(local);
    }

    private static TimeZoneInfo ResolveVietnamTimeZone()
    {
        foreach (var id in new[]
                 {
                     "Asia/Bangkok",
                     "SE Asia Standard Time"
                 })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }

    private sealed class RecurringRow
    {
        public int Id { get; init; }
        public string Name { get; init; } = string.Empty;
        public decimal Amount { get; init; }
        public string Currency { get; init; } = "VND";
        public RecurringFrequency Frequency { get; init; }
        public int Interval { get; init; }
        public DateOnly StartDate { get; init; }
        public DateOnly NextOccurrenceDate { get; init; }
        public DateOnly? EndDate { get; init; }
        public int AccountId { get; init; }
        public string AccountName { get; init; } = string.Empty;
        public int UserCategoryId { get; init; }
        public string CategoryName { get; init; } = string.Empty;
        public string? Note { get; init; }
        public bool IsActive { get; init; }
        public bool IsReminderEnabled {get;init;}
        public DateTime CreatedAt { get; init; }
        public DateTime? UpdatedAt { get; init; }
    }
}
