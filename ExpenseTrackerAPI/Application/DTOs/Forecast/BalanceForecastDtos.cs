using System.ComponentModel.DataAnnotations;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class BalanceForecastQuery
{
    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage = "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    /// <summary>Số ngày dự báo. Sau 30 ngày khoảng kém tin cậy hơn.</summary>
    [Range(7, 90)]
    public int HorizonDays { get; set; } = 30;

    [Range(28, 1095)]
    public int HistoryDays { get; set; } = 182;

    /// <summary>Ngày người dùng muốn xem, mặc định là ngày cuối kỳ.</summary>
    public DateOnly? TargetDate { get; set; }
}

public sealed class BalanceForecastDto
{
    public string Currency { get; set; } = "VND";

    public DateTime GeneratedAt { get; set; }

    /// <summary>false: chưa có tài khoản nên không có số dư để dự báo.</summary>
    public bool HasAccounts { get; set; }

    public decimal CurrentBalance { get; set; }

    public int HorizonDays { get; set; }

    /// <summary>Mức tin cậy của khoảng, 0.8 là khoảng 80%.</summary>
    public decimal Confidence { get; set; }

    /// <summary>weekly_bootstrap hoặc cold_start.</summary>
    public string Method { get; set; } = string.Empty;

    /// <summary>low, medium hoặc high.</summary>
    public string Reliability { get; set; } = string.Empty;

    /// <summary>
    /// COLD_START, SURVEY_USED, SHORT_HISTORY, LONG_HORIZON,
    /// NO_SCHEDULED_INCOME.
    /// </summary>
    public List<string> Warnings { get; set; } = [];

    public List<BalanceForecastPointDto> Points { get; set; } = [];

    public BalanceForecastPointDto? Target { get; set; }

    public BalanceRangeDto? LowestBalance { get; set; }

    public decimal ProbabilityEverNegative { get; set; }

    /// <summary>Các khoản đã cộng thẳng vào số dư.</summary>
    public List<BalanceScheduledFlowDto> ScheduledFlows { get; set; } = [];
}

public sealed class BalanceForecastPointDto
{
    public DateOnly Date { get; set; }

    public decimal Lower { get; set; }

    public decimal Median { get; set; }

    public decimal Upper { get; set; }

    public decimal ProbabilityNegative { get; set; }
}

public sealed class BalanceRangeDto
{
    public decimal Lower { get; set; }

    public decimal Median { get; set; }

    public decimal Upper { get; set; }
}

public sealed class BalanceScheduledFlowDto
{
    public DateOnly Date { get; set; }

    /// <summary>Số dương là tiền vào, số âm là tiền ra.</summary>
    public decimal Amount { get; set; }

    /// <summary>income, recurring hoặc loan.</summary>
    public string Kind { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    /// <summary>
    /// true: khoản thu đoán từ lịch sử (chưa có khoản thu định kỳ),
    /// không phải do người dùng khai báo.
    /// </summary>
    public bool IsEstimated { get; set; }
}

public sealed class BalanceOutcomeDto
{
    public List<BalanceForecastPointDto> Points { get; set; } = [];

    public BalanceForecastPointDto? Target { get; set; }

    public BalanceRangeDto? LowestBalance { get; set; }

    public decimal ProbabilityEverNegative { get; set; }
}

/// <summary>
/// Một món định mua, trả thẳng (Months = 0) hoặc trả góp.
/// </summary>
public sealed class PurchaseScenarioRequest
{
    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage = "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.01", "9999999999999999",
        ErrorMessage = "Giá phải lớn hơn 0.")]
    public decimal Price { get; set; }

    /// <summary>Tiền trả trước, trả vào ngày mua.</summary>
    [Range(typeof(decimal), "0", "9999999999999999")]
    public decimal DownPayment { get; set; }

    /// <summary>Số kỳ trả góp hằng tháng, 0 là trả thẳng.</summary>
    [Range(0, 60)]
    public int Months { get; set; } = 12;

    /// <summary>Lãi suất năm (%), tính trên dư nợ giảm dần.</summary>
    [Range(typeof(decimal), "0", "100")]
    public decimal AnnualInterestRate { get; set; }

    /// <summary>Phí chuyển đổi trả góp (% số tiền vay), trả vào ngày mua.</summary>
    [Range(typeof(decimal), "0", "20")]
    public decimal FeePercent { get; set; }

    /// <summary>Ngày mua, mặc định là ngày mai.</summary>
    public DateOnly? PurchaseDate { get; set; }

    [Range(7, 90)]
    public int HorizonDays { get; set; } = 90;
}

public sealed class InstallmentPaymentDto
{
    public DateOnly Date { get; set; }

    public decimal Amount { get; set; }

    /// <summary>0 là khoản trả vào ngày mua (trả trước và phí).</summary>
    public int Period { get; set; }
}

public sealed class InstallmentPlanDto
{
    public decimal Price { get; set; }

    public decimal DownPayment { get; set; }

    public decimal FinancedAmount { get; set; }

    public int Months { get; set; }

    public decimal MonthlyPayment { get; set; }

    public decimal Fee { get; set; }

    public decimal TotalPaid { get; set; }

    /// <summary>Tổng phải trả trừ giá món đồ: lãi cộng phí.</summary>
    public decimal ExtraCost { get; set; }

    public List<InstallmentPaymentDto> Payments { get; set; } = [];
}

public sealed class PurchaseScenarioDto
{
    public string Currency { get; set; } = "VND";

    public DateTime GeneratedAt { get; set; }

    public bool HasAccounts { get; set; }

    public decimal CurrentBalance { get; set; }

    public int HorizonDays { get; set; }

    public decimal Confidence { get; set; }

    public string Method { get; set; } = string.Empty;

    public string Reliability { get; set; } = string.Empty;

    public List<string> Warnings { get; set; } = [];

    public InstallmentPlanDto Plan { get; set; } = new();

    /// <summary>Số kỳ trả nằm ngoài khoảng dự báo, chưa thể hiện trong số dư.</summary>
    public int PaymentsAfterHorizon { get; set; }

    public BalanceOutcomeDto? Baseline { get; set; }

    public BalanceOutcomeDto? WithPurchase { get; set; }
}
