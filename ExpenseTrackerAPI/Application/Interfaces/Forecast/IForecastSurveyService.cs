using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastSurveyService
{
    Task<ForecastSurveyDto> GetAsync(
        int userId,
        CancellationToken cancellationToken = default);

    Task<ForecastSurveyDto> SaveAsync(
        int userId,
        SaveForecastSurveyRequest request,
        CancellationToken cancellationToken = default);
}