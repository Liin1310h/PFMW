using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastAnalysisService
{
    Task<ForecastOverviewDto> GetForecastOverviewAsync(
        int userId,
        ForecastAnalysisQuery query,
        CancellationToken cancellationToken = default);
}
