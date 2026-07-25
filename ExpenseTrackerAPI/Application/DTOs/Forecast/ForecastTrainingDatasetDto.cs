namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class ForecastTrainingDatasetDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    public DateOnly FromDate { get; set; }

    public DateOnly ToDate { get; set; }

    public int CalendarDayCount { get; set; }

    public int NonZeroDayCount { get; set; }

    public ForecastReadinessLevel Readiness { get; set; }

    public string ReadinessReason { get; set; }
        = string.Empty;

    public ForecastDatasetStatisticsDto Statistics
        { get; set; } = new();

    public List<DailySpendingPointDto> DailySpending
        { get; set; } = [];
}
