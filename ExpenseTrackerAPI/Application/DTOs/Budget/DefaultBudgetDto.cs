using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs.Budget;

/// <summary>
/// Phân bổ ngân sách mặc định cho một danh mục con.
/// </summary>
public class DefaultBudgetChildAllocationRequest
{
    public int UserCategoryId { get; set; }

    public decimal Amount { get; set; }
}

/// <summary>
/// Tạo hoặc ghi đè ngân sách mặc định.
///
/// Nếu UserCategoryId là danh mục cha:
/// - ChildAllocations = null: giữ nguyên phân bổ con hiện tại.
/// - ChildAllocations = []: xóa toàn bộ phân bổ con cùng kỳ.
/// - ChildAllocations có phần tử: thay thế phân bổ con hiện tại.
///
/// Nếu UserCategoryId là danh mục con:
/// ChildAllocations bị bỏ qua.
/// </summary>
public class CreateDefaultBudgetRequest
{
    public int UserCategoryId { get; set; }

    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    public string EffectiveFromMonth { get; set; } = string.Empty;

    public string? EffectiveToMonth { get; set; }

    public List<DefaultBudgetChildAllocationRequest>?
        ChildAllocations { get; set; }
}

/// <summary>
/// Cập nhật ngân sách mặc định.
/// Không cho đổi danh mục và tháng bắt đầu.
/// </summary>
public class UpdateDefaultBudgetRequest
{
    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    public string? EffectiveToMonth { get; set; }

    public List<DefaultBudgetChildAllocationRequest>?
        ChildAllocations { get; set; }
}

public class DefaultBudgetResponseDto
{
    public int Id { get; set; }

    public int UserCategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public string CategoryIcon { get; set; } = string.Empty;

    public string CategoryColor { get; set; } = string.Empty;

    public int? ParentCategoryId { get; set; }

    public decimal Amount { get; set; }

    public string Currency { get; set; } = string.Empty;

    public string EffectiveFromMonth { get; set; } = string.Empty;

    public string? EffectiveToMonth { get; set; }

    public BudgetAggregationMode AggregationMode { get; set; }

    /// <summary>
    /// True khi danh mục con tự nhận phần tiền còn lại của cha.
    /// </summary>
    public bool IsAutoAllocated { get; set; }

    /// <summary>
    /// Cha tổng hợp không được sửa trực tiếp.
    /// Con tự phân bổ có thể được sửa để chuyển thành phân bổ thủ công.
    /// </summary>
    public bool CanEdit { get; set; }

    /// <summary>
    /// Cha tổng hợp và con tự phân bổ không được xóa trực tiếp.
    /// </summary>
    public bool CanDelete { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime? UpdatedAt { get; set; }
}