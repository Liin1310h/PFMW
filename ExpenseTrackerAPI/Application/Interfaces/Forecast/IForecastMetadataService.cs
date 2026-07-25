using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastMetadataService
{
   Task UpdateCategoryPriorityAsync(
        int userId,
        int categoryId,
        SpendingPriority priority,
        bool applyToChildren,
        CancellationToken cancellationToken = default);
    
    Task UpdateTransactionTreatmentAsync(
        int userId,
        int transactionId,
        ForecastTreatment treatment,
        CancellationToken cancellationToken = default);
}