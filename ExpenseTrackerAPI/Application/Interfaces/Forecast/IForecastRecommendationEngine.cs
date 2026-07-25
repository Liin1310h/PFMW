using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Interfaces;

public interface IForecastRecommendationEngine
{
    ForecastRecommendationResult BuildRecommendations(
        ForecastRiskLevel riskLevel,
        decimal centralBalanceShortage,
        decimal worstCaseBalanceShortage,
        IReadOnlyList<CategoryForecastRiskDto> categories,
        decimal totalVariableForecast);
}

public sealed class ForecastRecommendationResult
{
    public decimal RequiredReductionAmount { get; init; }
    public decimal RecommendedReductionAmount { get; init; }
    public decimal UncoveredReductionAmount { get; init; }

    public List<ForecastRecommendationDto> Recommendations { get; init; } = [];
}
