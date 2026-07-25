using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.DTOs;

public class CreateUserCategoryRequest
{
    public string Name { get; set; } = string.Empty;
    public string Icon { get; set; } = "tag";
    public string Color { get; set; } = "#000000";
    public string? Description { get; set; }
    public CategoryType Type { get; set; }
    public int SortOrder { get; set; }
    public SpendingPriority SpendingPriority { get; set; } = SpendingPriority.Essential;
}

public class UpdateUserCategoryRequest
{
    public string Name { get; set; } = string.Empty;
    public string Icon { get; set; } = "tag";
    public string Color { get; set; } = "#000000";
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public SpendingPriority? SpendingPriority { get; set; }
}

public class CreateCategoryChildRequest
{
    public string Name { get; set; } = string.Empty;
    public string Icon { get; set; } = "tag";
    public string Color { get; set; } = "#000000";
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public SpendingPriority? SpendingPriority { get; set; }
}

public class AddCategoryChildrenRequest
{
    public List<CreateCategoryChildRequest> Children { get; set; } = [];
    public string? MoveExistingTransactionsToChildName { get; set; }
    public SpendingPriority? SpendingPriority { get; set; }
}

public class InitializeCategoriesFromTemplatesRequest
{
    public List<int> TemplateIds { get; set; } = [];
}