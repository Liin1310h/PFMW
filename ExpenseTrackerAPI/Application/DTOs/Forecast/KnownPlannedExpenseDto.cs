namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class KnownPlannedExpenseDto
{
    public int RecurringTransactionId { get; set; }

    public string Name { get; set; } = string.Empty;

    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    public int CategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public int AccountId { get; set; }

    public string AccountName { get; set; } = string.Empty;
}
