namespace ExpenseTrackerAPI.Application.DTOs.Forecast.ML;

/// <summary>
/// Request gửi AIServer (POST api/ai/balance-forecast).
/// </summary>
public class MlBalanceForecastRequestDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    /// <summary>Ngày cuối đã tính vào CurrentBalance, dự báo bắt đầu từ hôm sau.</summary>
    public DateOnly AsOfDate { get; set; }

    public decimal CurrentBalance { get; set; }

    /// <summary>Chi biến động theo ngày, giống dữ liệu của dự báo 7 ngày.</summary>
    public List<MlDailySpendingPointDto> DailySpending { get; set; } = [];

    /// <summary>Khoản đã biết: số dương là tiền vào, số âm là tiền ra.</summary>
    public List<MlScheduledFlowDto> ScheduledFlows { get; set; } = [];

    public int HorizonDays { get; set; } = 30;

    public decimal Confidence { get; set; } = 0.8m;

    public DateOnly? TargetDate { get; set; }

    public MlColdStartSurveyDto? Survey { get; set; }
}

public sealed class MlScheduledFlowDto
{
    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }

    /// <summary>income, recurring, loan hoặc other.</summary>
    public string Kind { get; set; } = "other";

    public string Label { get; set; } = string.Empty;
}

public sealed class MlBalanceForecastResponseDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    public DateTime GeneratedAt { get; set; }

    public string Method { get; set; } = string.Empty;

    public string Reliability { get; set; } = string.Empty;

    public List<string> Warnings { get; set; } = [];

    public int HistoryDayCount { get; set; }

    public int WeeksUsed { get; set; }

    public int Simulations { get; set; }

    public decimal Confidence { get; set; }

    public List<MlBalancePointDto> Points { get; set; } = [];

    public MlBalancePointDto Target { get; set; } = new();

    public MlBalanceRangeDto LowestBalance { get; set; } = new();

    public decimal ProbabilityEverNegative { get; set; }
}

public sealed class MlBalancePointDto
{
    public DateOnly Date { get; set; }

    public decimal Lower { get; set; }

    public decimal Median { get; set; }

    public decimal Upper { get; set; }

    public decimal ProbabilityNegative { get; set; }
}

public sealed class MlBalanceRangeDto
{
    public decimal Lower { get; set; }

    public decimal Median { get; set; }

    public decimal Upper { get; set; }
}

public sealed class MlBalanceOutcomeDto
{
    public List<MlBalancePointDto> Points { get; set; } = [];

    public MlBalancePointDto Target { get; set; } = new();

    public MlBalanceRangeDto LowestBalance { get; set; } = new();

    public decimal ProbabilityEverNegative { get; set; }
}

/// <summary>
/// Request gửi AIServer (POST api/ai/balance-scenario): như dự báo số dư,
/// thêm các khoản của tình huống cần thử.
/// </summary>
public sealed class MlBalanceScenarioRequestDto : MlBalanceForecastRequestDto
{
    public List<MlScheduledFlowDto> ScenarioFlows { get; set; } = [];
}

public sealed class MlBalanceScenarioResponseDto
{
    public int UserId { get; set; }

    public string Currency { get; set; } = "VND";

    public DateTime GeneratedAt { get; set; }

    public string Method { get; set; } = string.Empty;

    public string Reliability { get; set; } = string.Empty;

    public List<string> Warnings { get; set; } = [];

    public decimal Confidence { get; set; }

    public MlBalanceOutcomeDto Baseline { get; set; } = new();

    public MlBalanceOutcomeDto WithScenario { get; set; } = new();
}
