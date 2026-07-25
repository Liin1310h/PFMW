using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Domain.Entities;

public sealed class RecurringTransaction
{
    public int Id { get; set; }

    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public string Name { get; set; } = string.Empty;

    public decimal Amount { get; set; }
    public string Currency { get; set; } = "VND";

    public RecurringFrequency Frequency { get; set; }
    public int Interval { get; set; } = 1;

    /// <summary>
    /// Ngày neo ban đầu của chu kỳ.
    /// Với Monthly/Yearly, ngày/tháng của trường này được dùng để tránh lệch lịch.
    /// </summary>
    public DateOnly StartDate { get; set; }

    /// <summary>
    /// Mốc phát sinh tiếp theo đã được ghi nhận.
    /// Provider vẫn có thể tự đưa mốc này lên tương lai nếu nó đã cũ.
    /// </summary>
    public DateOnly NextOccurrenceDate { get; set; }

    public DateOnly? EndDate { get; set; }
    public bool IsReminderEnabled { get; set; } = true;
    public int AccountId { get; set; }
    public Account Account { get; set; } = null!;

    public int UserCategoryId { get; set; }
    public UserCategory UserCategory { get; set; } = null!;

    public string? Note { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}
