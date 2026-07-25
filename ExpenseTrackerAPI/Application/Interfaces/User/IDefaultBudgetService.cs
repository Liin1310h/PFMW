using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Budget;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IDefaultBudgetService
{
    Task<IReadOnlyList<DefaultBudgetResponseDto>> GetDefaultBudgetsAsync(int userId);

    Task<DefaultBudgetResponseDto> CreateDefaultBudgetAsync(CreateDefaultBudgetRequest request,int userId);

    Task<DefaultBudgetResponseDto> UpdateDefaultBudgetAsync(int id,UpdateDefaultBudgetRequest request,int userId);

    Task DeleteDefaultBudgetAsync(int id,int userId);
}