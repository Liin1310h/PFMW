namespace ExpenseTrackerAPI.Application.DTOs;

/// <summary>Ước tính tổng chi của tháng hiện tại.</summary>
public class MonthOutlookDto
{
    public string Currency { get; set; } = "VND";

    /// <summary>Đã chi từ đầu tháng đến nay.</summary>
    public decimal SpentAmount { get; set; }

    /// <summary>Chi thường ngày dự kiến cho các ngày còn lại.</summary>
    public decimal VariableAmount { get; set; }

    /// <summary>Khoản định kỳ và kỳ trả nợ còn đến hạn trong tháng.</summary>
    public decimal PlannedAmount { get; set; }

    public decimal EstimatedTotal { get; set; }
}
