using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IMlForecastClient
{
    Task<MlForecastResponseDto> ForecastAsync(
        MlForecastRequestDto request,
        CancellationToken cancellationToken = default);

    Task<MlBalanceForecastResponseDto> BalanceForecastAsync(
        MlBalanceForecastRequestDto request,
        CancellationToken cancellationToken = default);

    Task<MlBalanceScenarioResponseDto> BalanceScenarioAsync(
        MlBalanceScenarioRequestDto request,
        CancellationToken cancellationToken = default);
}
