using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces.User;

public interface IPlannedExpenseProvider
{
    Task<IReadOnlyList<KnownPlannedExpenseDto>>
        GetKnownPlannedExpensesAsync(
            int userId,
            DateOnly fromDate,
            DateOnly toDate,
            string targetCurrency,
            CancellationToken cancellationToken = default);
}
