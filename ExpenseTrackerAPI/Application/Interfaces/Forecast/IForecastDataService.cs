using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastDataService
{
   Task<ForecastTrainingDatasetDto> BuildTrainingDatasetAsync(
        int userId,
        string targetCurrency,
        int historyDays = 365,
        bool includeToday = false,
        CancellationToken cancellationToken = default);
}