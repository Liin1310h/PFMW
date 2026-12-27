using System.ComponentModel.DataAnnotations;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class ForecastAnalysisQuery
{
    [Required]
    [RegularExpression(
        "^[A-Za-z]{3,10}$",
        ErrorMessage = "Đơn vị tiền tệ phải gồm từ 3 đến 10 chữ cái.")]
    public string Currency { get; set; } = "VND";

    [Range(7, 1095)]
    public int HistoryDays { get; set; } = 90;

    [Range(1, 31)]
    public int ForecastDays { get; set; } = 7;

    /// <summary>
    /// Cửa sổ gần đây dùng để phản ánh thay đổi hành vi ngắn hạn.
    /// </summary>
    [Range(7, 180)]
    public int CategoryLookbackDays { get; set; } = 28;

    [Range(typeof(decimal), "0", "100")]
    public decimal SafetyBufferPercent { get; set; } = 10m;

    public bool IncludeTodayInTraining { get; set; }
}

public enum ForecastRiskLevel
{
    Safe = 1,
    Warning = 2,
    Critical = 3
}

public sealed class ForecastOverviewDto
{
    public int UserId { get; set; }
    public string Currency { get; set; } = "VND";
    public DateTime GeneratedAt { get; set; }

    public ForecastRiskLevel RiskLevel { get; set; }
    public string RiskSummary { get; set; } = string.Empty;

    public ForecastModelSummaryDto Model { get; set; } = new();
    public ForecastBalanceRiskDto Balance { get; set; } = new();

    public List<ForecastDailyOverviewDto> DailyForecasts { get; set; } = [];
    public List<KnownPlannedExpenseDto> PlannedExpenses { get; set; } = [];
    public List<CategoryForecastRiskDto> Categories { get; set; } = [];
    public List<ForecastRecommendationDto> Recommendations { get; set; } = [];

    public decimal RequiredReductionAmount { get; set; }
    public decimal RecommendedReductionAmount { get; set; }
    public decimal UncoveredReductionAmount { get; set; }
}

public sealed class ForecastModelSummaryDto
{
    public string ModelUsed { get; set; } = string.Empty;
    public string SelectionReason { get; set; } = string.Empty;

    public int HistoryDayCount { get; set; }
    public int NonZeroDayCount { get; set; }

    public int ClippedOutlierCount { get; set; }
    public decimal? OutlierUpperBound { get; set; }

    public int ValidationDays { get; set; }
    public decimal? BaselineMae { get; set; }
    public decimal? BaselineWape { get; set; }
    public decimal? ProphetMae { get; set; }
    public decimal? ProphetWape { get; set; }

    public bool MlCacheHit { get; set; }
}

public sealed class ForecastDailyOverviewDto
{
    public DateOnly Date { get; set; }

    public decimal VariableAmount { get; set; }
    public decimal VariableLowerAmount { get; set; }
    public decimal VariableUpperAmount { get; set; }

    public decimal KnownPlannedAmount { get; set; }

    public decimal TotalAmount { get; set; }
    public decimal TotalLowerAmount { get; set; }
    public decimal TotalUpperAmount { get; set; }
}

public sealed class ForecastBalanceRiskDto
{
    /// <summary>False: người dùng chưa có tài khoản, các số dư bên dưới không có ý nghĩa.</summary>
    public bool HasAccounts { get; set; }

    public decimal CurrentBalance { get; set; }
    public decimal SafetyBufferAmount { get; set; }

    public decimal ForecastVariableAmount { get; set; }
    public decimal ForecastVariableLowerAmount { get; set; }
    public decimal ForecastVariableUpperAmount { get; set; }

    public decimal KnownPlannedAmount { get; set; }

    public decimal ProjectedBalance { get; set; }
    public decimal ProjectedBestCaseBalance { get; set; }
    public decimal ProjectedWorstCaseBalance { get; set; }

    public decimal CentralShortageAmount { get; set; }
    public decimal WorstCaseShortageAmount { get; set; }
}

public sealed class CategoryForecastRiskDto
{
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    public SpendingPriority SpendingPriority { get; set; }

    /// <summary>Tiền chi trong cửa sổ gần đây.</summary>
    public decimal RecentSpendingAmount { get; set; }

    /// <summary>Tỷ trọng chỉ tính trong cửa sổ gần đây.</summary>
    public decimal RecentSpendingShare { get; set; }

    /// <summary>Tiền chi trong cửa sổ lịch sử tham chiếu.</summary>
    public decimal HistoricalSpendingAmount { get; set; }

    /// <summary>Tỷ trọng chỉ tính trong cửa sổ lịch sử tham chiếu.</summary>
    public decimal HistoricalSpendingShare { get; set; }

    /// <summary>Số ngày thực sự có chi tiêu trong cửa sổ gần đây.</summary>
    public int RecentActiveDayCount { get; set; }

    /// <summary>Alpha dùng để kết hợp tỷ trọng gần đây và lịch sử.</summary>
    public decimal RecentShareWeight { get; set; }

    /// <summary>Tỷ trọng cuối cùng dùng để phân bổ tổng dự báo.</summary>
    public decimal AllocationShare { get; set; }

    public decimal ProjectedVariableAmount { get; set; }
    public decimal ProjectedVariableUpperAmount { get; set; }
    public decimal KnownPlannedAmount { get; set; }
    public decimal ProjectedTotalAmount { get; set; }

    public bool HasBudget { get; set; }
    public decimal BudgetAmount { get; set; }
    public decimal ActualSpentInBudgetPeriods { get; set; }

    /// <summary>
    /// Gồm mức vượt của chính danh mục và phần được chia từ ngân sách cha.
    /// </summary>
    public decimal ProjectedOverBudgetAmount { get; set; }
    public decimal ProjectedUpperOverBudgetAmount { get; set; }

    public List<CategoryBudgetPeriodRiskDto> BudgetPeriods { get; set; } = [];
}

public sealed class CategoryBudgetPeriodRiskDto
{
    public DateOnly PeriodStart { get; set; }

    public decimal BudgetAmount { get; set; }
    public decimal ActualSpentAmount { get; set; }

    public decimal ProjectedVariableAmount { get; set; }
    public decimal ProjectedVariableUpperAmount { get; set; }
    public decimal KnownPlannedAmount { get; set; }

    public decimal ProjectedPeriodTotal { get; set; }
    public decimal ProjectedUpperPeriodTotal { get; set; }

    public decimal OverBudgetAmount { get; set; }
    public decimal UpperOverBudgetAmount { get; set; }
}

public sealed class ForecastRecommendationDto
{
    public int CategoryId { get; set; }
    public string CategoryName { get; set; } = string.Empty;
    public SpendingPriority SpendingPriority { get; set; }

    public decimal RecommendationScore { get; set; }

    public decimal ProjectedVariableAmount { get; set; }
    public decimal RecommendedReductionAmount { get; set; }
    public decimal RecommendedReductionPercent { get; set; }

    public string Reason { get; set; } = string.Empty;
}