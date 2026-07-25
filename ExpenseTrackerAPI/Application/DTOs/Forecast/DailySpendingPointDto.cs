namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class DailySpendingPointDto
{
    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }
}
