using ExpenseTrackerAPI.Application.DTOs;

namespace ExpenseTrackerAPI.Application.Interfaces.Admin;

public interface IAdminCategoryTemplateService
{
    Task<IReadOnlyList<AdminCategoryTemplateDto>> GetTemplatesAsync(
        string? search,
        bool includeInactive = true);

    Task<AdminCategoryTemplateDto> GetTemplateByIdAsync(int id);

    Task<AdminCategoryTemplateDto> CreateTemplateAsync(
        CreateCategoryTemplateRequest request);

    Task<AdminCategoryTemplateDto> UpdateTemplateAsync(
        int id,
        UpdateCategoryTemplateRequest request);

    Task DeactivateTemplateAsync(int id);

    Task RestoreTemplateAsync(int id);

    Task DeleteTemplateAsync(int id);
}