using System.ComponentModel.DataAnnotations;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs.Forecast;

public sealed class UpdateSpendingPriorityRequest
{
    [EnumDataType(
        typeof(SpendingPriority),
        ErrorMessage =
            "Mức độ ưu tiên danh mục không hợp lệ.")]
    public SpendingPriority Priority { get; set; }

    public bool ApplyToChildren { get; set; }
}
