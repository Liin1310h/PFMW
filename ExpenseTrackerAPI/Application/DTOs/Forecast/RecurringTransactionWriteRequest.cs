using System.ComponentModel.DataAnnotations;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs;

public abstract class RecurringTransactionWriteRequest
    : IValidatableObject
{
    [Required]
    [StringLength(100, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [Range(
        typeof(decimal),
        "0.01",
        "9999999999999999",
        ErrorMessage = "Số tiền phải lớn hơn 0.")]
    public decimal Amount { get; set; }

    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage =
            "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    [EnumDataType(
        typeof(RecurringFrequency),
        ErrorMessage =
            "Chu kỳ định kỳ không hợp lệ.")]
    public RecurringFrequency Frequency { get; set; }

    [Range(1, 365)]
    public int Interval { get; set; } = 1;

    public DateOnly StartDate { get; set; }

    public DateOnly? EndDate { get; set; }

    [Range(1, int.MaxValue)]
    public int AccountId { get; set; }

    [Range(1, int.MaxValue)]
    public int UserCategoryId { get; set; }

    [StringLength(500)]
    public string? Note { get; set; }

    public bool IsActive { get; set; } = true;

    public bool IsReminderEnabled { get; set; } = true;

    public IEnumerable<ValidationResult> Validate(
        ValidationContext validationContext)
    {
        if (StartDate == default)
        {
            yield return new ValidationResult(
                "Ngày bắt đầu không hợp lệ.",
                [nameof(StartDate)]);
        }

        if (EndDate.HasValue &&
            EndDate.Value < StartDate)
        {
            yield return new ValidationResult(
                "Ngày kết thúc không được nhỏ hơn ngày bắt đầu.",
                [nameof(EndDate)]);
        }
    }
}

public sealed class CreateRecurringTransactionRequest
    : RecurringTransactionWriteRequest
{
}

public sealed class UpdateRecurringTransactionRequest
    : RecurringTransactionWriteRequest
{
}

public sealed class SetRecurringTransactionActiveRequest
{
    public bool IsActive { get; set; }
}

public sealed class RecurringTransactionQuery
{
    public bool IncludeInactive { get; set; }
}

public sealed class RecurringTransactionDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    public RecurringFrequency Frequency { get; set; }

    public int Interval { get; set; }

    public DateOnly StartDate { get; set; }

    public DateOnly NextOccurrenceDate { get; set; }

    public DateOnly? EndDate { get; set; }

    public int AccountId { get; set; }

    public string AccountName { get; set; } = string.Empty;

    public int UserCategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public string? Note { get; set; }

    public bool IsActive { get; set; }

    public bool IsReminderEnabled { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }
}
