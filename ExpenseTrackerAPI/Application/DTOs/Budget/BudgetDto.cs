using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs;

/// <summary>
/// Phân bổ ngân sách tháng cho một danh mục con.
/// </summary>
public class BudgetChildAllocationDto
{
    public int UserCategoryId { get; set; }

    public decimal Amount { get; set; }
}

/// <summary>
/// Tạo hoặc cập nhật ngân sách của một danh mục trong một tháng.
///
/// Nếu UserCategoryId là danh mục cha:
/// - ChildAllocations = null: giữ nguyên phân bổ con hiện tại.
/// - ChildAllocations = []: xóa toàn bộ phân bổ con trong tháng.
/// - ChildAllocations có phần tử: thay thế phân bổ hiện tại.
///
/// Nếu UserCategoryId là danh mục con:
/// ChildAllocations bị bỏ qua.
/// </summary>
public class CreateBudgetDto
{
    public int UserCategoryId { get; set; }

    public decimal Amount { get; set; }

    public string Currency { get; set; } = "VND";

    public string Month { get; set; } = string.Empty;

    public List<BudgetChildAllocationDto>?
        ChildAllocations { get; set; }
}

public class BudgetResponseDto
{
    public int Id { get; set; }

    public int UserCategoryId { get; set; }

    public string CategoryName { get; set; } = string.Empty;

    public string CategoryIcon { get; set; } = string.Empty;

    public string CategoryColor { get; set; } = string.Empty;

    public int? ParentCategoryId { get; set; }

    public string Month { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    public decimal Spent { get; set; }

    public decimal Remaining { get; set; }

    public decimal Percentage { get; set; }

    public string Currency { get; set; } = string.Empty;

    public BudgetSource Source { get; set; }

    public BudgetAggregationMode AggregationMode { get; set; }

    public bool IsAutoAllocated { get; set; }

    public bool IsCustomized { get; set; }

    public bool CanEdit { get; set; }

    public bool CanDelete { get; set; }
}