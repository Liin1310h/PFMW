namespace ExpenseTrackerAPI.Application.Services.Forecast;

/// <summary>Mức vượt ngân sách dự kiến của một danh mục con.</summary>
public sealed record ChildOverrun(
    int CategoryId,
    decimal OverBudgetAmount,
    decimal ProjectedVariableAmount);

/// <summary>
/// Chuyển phần vượt ngân sách của danh mục cha xuống các danh mục con.
///
/// Ngân sách cha bao trùm cả nhánh, nên không được cộng thêm vào mức vượt của
/// các con. Mức vượt của nhánh là giá trị lớn hơn giữa mức vượt của cha và
/// tổng mức vượt của các con; phần chênh lệch (nếu có) được chia cho các con.
/// </summary>
public static class ParentBudgetAllocator
{
    /// <returns>Phần vượt cộng thêm theo từng danh mục con.</returns>
    public static IReadOnlyDictionary<int, decimal> AllocateExcess(
        decimal parentOverBudgetAmount,
        IReadOnlyList<ChildOverrun> children)
    {
        ArgumentNullException.ThrowIfNull(children);

        var result = new Dictionary<int, decimal>();

        var excess =
            parentOverBudgetAmount -
            children.Sum(x => Math.Max(0m, x.OverBudgetAmount));

        if (excess <= 0m || children.Count == 0)
        {
            return result;
        }

        var totalWeight = children.Sum(
            x => Math.Max(0m, x.ProjectedVariableAmount));

        var assigned = 0m;

        for (var index = 0; index < children.Count; index++)
        {
            var child = children[index];

            // Con cuối nhận phần còn lại để tổng không lệch do làm tròn.
            var amount = index == children.Count - 1
                ? excess - assigned
                : totalWeight > 0m
                    ? excess *
                      Math.Max(0m, child.ProjectedVariableAmount) /
                      totalWeight
                    : excess / children.Count;

            result[child.CategoryId] = amount;
            assigned += amount;
        }

        return result;
    }
}
