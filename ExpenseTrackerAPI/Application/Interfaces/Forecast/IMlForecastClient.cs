using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IMlForecastClient
{
    Task<MlForecastResponseDto> ForecastAsync(
        MlForecastRequestDto request,
        CancellationToken cancellationToken = default);
}
