namespace ExpenseTrackerAPI.Domain.Enums;

/// <summary>
/// Cách hình thành và quản lý ngân sách của danh mục.
/// </summary>
public enum BudgetAggregationMode
{
    /// <summary>
    /// Ngân sách độc lập của một danh mục.
    ///
    /// Áp dụng cho danh mục không có con hoặc
    /// danh mục con được người dùng nhập trực tiếp.
    /// </summary>
    Individual = 1,

    /// <summary>
    /// Ngân sách cha được người dùng nhập trực tiếp.
    ///
    /// Ngân sách này quản lý tổng chi tiêu của cả nhánh,
    /// bao gồm danh mục cha và toàn bộ danh mục con.
    /// </summary>
    ManualParent = 2,

    /// <summary>
    /// Ngân sách cha được hệ thống tự tạo bằng tổng
    /// ngân sách của tất cả danh mục con.
    ///
    /// Không được chỉnh sửa trực tiếp.
    /// </summary>
    AggregateFromChildren = 3
}