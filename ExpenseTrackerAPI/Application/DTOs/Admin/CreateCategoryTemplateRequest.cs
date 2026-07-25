using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs;

public class CreateCategoryTemplateRequest
{
    public string Code { get; set; } = string.Empty;

    public string Name { get; set; } = string.Empty;

    public CategoryType Type { get; set; }

    public int? ParentTemplateId { get; set; }

    public string Icon { get; set; } = "tag";

    public string Color { get; set; } = "#000000";

    public string? Description { get; set; }

    public int SortOrder { get; set; }
    public SpendingPriority? SpendingPriority { get; set; }
}