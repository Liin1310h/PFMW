using ExpenseTrackerAPI.Application.DTOs;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IRecurringTransactionService
{
    Task<IReadOnlyList<RecurringTransactionDto>> GetAllAsync(
        int userId,
        bool includeInactive,
        CancellationToken cancellationToken = default);

    Task<RecurringTransactionDto> GetByIdAsync(
        int userId,
        int recurringTransactionId,
        CancellationToken cancellationToken = default);

    Task<RecurringTransactionDto> CreateAsync(
        int userId,
        CreateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default);

    Task<RecurringTransactionDto> UpdateAsync(
        int userId,
        int recurringTransactionId,
        UpdateRecurringTransactionRequest request,
        CancellationToken cancellationToken = default);

    Task SetActiveAsync(
        int userId,
        int recurringTransactionId,
        bool isActive,
        CancellationToken cancellationToken = default);

    Task DeleteAsync(
        int userId,
        int recurringTransactionId,
        CancellationToken cancellationToken = default);
}
