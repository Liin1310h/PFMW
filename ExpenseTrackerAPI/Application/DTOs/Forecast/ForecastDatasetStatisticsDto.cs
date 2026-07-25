namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class ForecastDatasetStatisticsDto
{
    public int TotalExpenseTransactions { get; set; }

    public int IncludedTransactions { get; set; }

    public int ExcludedRecurringTransactions { get; set; }

    public int ExcludedExceptionalTransactions { get; set; }

    public int ExcludedMandatoryTransactions { get; set; }

    public int ExcludedLoanTransactions { get; set; }

    public int ExcludedMissingCategoryTransactions { get; set; }

    public int ExcludedTransactions =>
        Math.Max(
            0,
            TotalExpenseTransactions -
            IncludedTransactions);
}
