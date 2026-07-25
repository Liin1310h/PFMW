using System.Text.Json.Serialization;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast.ML;

public sealed class MlForecastRequestDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    public DateOnly FromDate { get; set; }

    public DateOnly ToDate { get; set; }

    public int CalendarDayCount { get; set; }

    public int NonZeroDayCount { get; set; }

    public int Readiness { get; set; }

    public string ReadinessReason { get; set; } = string.Empty;

    public MlForecastDatasetStatisticsDto? Statistics { get; set; }

    public List<MlDailySpendingPointDto> DailySpending
        { get; set; } = [];

    public int ForecastDays { get; set; } = 7;

    [JsonPropertyName("survey")]
    public MlColdStartSurveyDto? Survey { get; set; }
}

public sealed class MlForecastDatasetStatisticsDto
{
    public int TotalExpenseTransactions { get; set; }

    public int IncludedTransactions { get; set; }

    public int ExcludedRecurringTransactions { get; set; }

    public int ExcludedExceptionalTransactions { get; set; }

    public int ExcludedMandatoryTransactions { get; set; }

    public int ExcludedLoanTransactions { get; set; }

    public int ExcludedMissingCategoryTransactions { get; set; }

    public int ExcludedTransactions { get; set; }
}

public sealed class MlDailySpendingPointDto
{
    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }
}

public sealed class MlColdStartSurveyDto
{
    [JsonPropertyName("monthly_variable_budget")]
    public decimal MonthlyVariableBudget { get; set; }

    [JsonPropertyName("weekend_multiplier")]
    public decimal WeekendMultiplier { get; set; } = 1.25m;

    [JsonPropertyName("active_spending_days_per_week")]
    public int ActiveSpendingDaysPerWeek { get; set; } = 7;
}

public sealed class MlForecastResponseDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    public DateTime GeneratedAt { get; set; }

    public string ModelUsed { get; set; } = string.Empty;

    public string SelectionReason { get; set; } = string.Empty;

    public int HistoryDayCount { get; set; }

    public int NonZeroDayCount { get; set; }

    public int ClippedOutlierCount { get; set; }

    public decimal? OutlierUpperBound { get; set; }

    public MlModelValidationDto Validation { get; set; } = new();

    public List<MlForecastPointDto> Forecasts
        { get; set; } = [];

    public decimal TotalAmount { get; set; }

    public decimal TotalLowerAmount { get; set; }

    public decimal TotalUpperAmount { get; set; }

    public bool CacheHit { get; set; }
}

public sealed class MlForecastPointDto
{
    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }

    public decimal LowerAmount { get; set; }

    public decimal UpperAmount { get; set; }
}

public sealed class MlModelValidationDto
{
    public int ValidationDays { get; set; }

    public decimal? BaselineMae { get; set; }

    public decimal? BaselineWape { get; set; }

    public decimal? ProphetMae { get; set; }

    public decimal? ProphetWape { get; set; }
}
