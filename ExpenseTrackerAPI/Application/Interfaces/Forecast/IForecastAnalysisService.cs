using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastAnalysisService
{
    Task<ForecastOverviewDto> GetForecastOverviewAsync(
        int userId,
        ForecastAnalysisQuery query,
        CancellationToken cancellationToken = default);

    Task<BalanceForecastDto> GetBalanceForecastAsync(
        int userId,
        BalanceForecastQuery query,
        CancellationToken cancellationToken = default);

    Task<PurchaseScenarioDto> GetPurchaseScenarioAsync(
        int userId,
        PurchaseScenarioRequest request,
        CancellationToken cancellationToken = default);
}
