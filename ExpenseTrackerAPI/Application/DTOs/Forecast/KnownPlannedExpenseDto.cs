namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class KnownPlannedExpenseDto
{
    /// <summary>Id lịch định kỳ, bằng 0 nếu là kỳ trả nợ.</summary>
    public int RecurringTransactionId { get; set; }

    /// <summary>Id khoản vay, chỉ có giá trị khi là kỳ trả nợ.</summary>
    public int? LoanId { get; set; }

    /// <summary>Kỳ trả nợ thứ bao nhiêu.</summary>
    public int? LoanPeriod { get; set; }

    public string Name { get; set; } = string.Empty;

    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    /// <summary>Bằng 0 với kỳ trả nợ vì khoản vay không có danh mục.</summary>
    public int CategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public int AccountId { get; set; }

    public string AccountName { get; set; } = string.Empty;
}
