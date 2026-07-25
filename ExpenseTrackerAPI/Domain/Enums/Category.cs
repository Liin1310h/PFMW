namespace ExpenseTrackerAPI.Domain.Enums;
/// <summary>
/// Loại danh mục
/// </summary>
public enum CategoryType
{
    Expense = 1,
    Income = 2
}

/// <summary>
/// Trạng thái của danh mục hệ thống
/// </summary>
public enum SystemCategoryStatus
{
    Active = 1,
    Deprecated = 2
}