using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Domain.Entities;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IUserCategoryService
{
    Task<IReadOnlyList<UserCategory>> GetCategoriesByUserIdAsync( int userId, bool includeArchived = false);

    Task<UserCategory?> GetCategoryByIdAsync(int id,int userId);

    Task<UserCategory> CreateCategoryAsync(CreateUserCategoryRequest request,int userId);

    Task<IReadOnlyList<UserCategory>> AddChildrenAsync(int parentCategoryId,AddCategoryChildrenRequest request,int userId);

    Task UpdateCategoryAsync(int id,UpdateUserCategoryRequest request,int userId);

    Task ArchiveCategoryAsync(int id,int userId);

    Task RestoreCategoryAsync(int id,int userId);

    Task DeleteCategoryAsync(int id,int userId);

    Task<IReadOnlyList<UserCategory>> InitializeFromTemplatesAsync(int userId, InitializeCategoriesFromTemplatesRequest request);
}