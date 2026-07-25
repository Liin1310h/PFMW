using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class ForecastRecommendationEngine
    : IForecastRecommendationEngine
{
    public ForecastRecommendationResult BuildRecommendations(
        ForecastRiskLevel riskLevel,
        decimal centralBalanceShortage,
        decimal worstCaseBalanceShortage,
        IReadOnlyList<CategoryForecastRiskDto> categories,
        decimal totalVariableForecast)
    {
        var centralBudgetOverrun = categories.Sum(
            x => Math.Max(0m, x.ProjectedOverBudgetAmount));

        var upperBudgetOverrun = categories.Sum(
            x => Math.Max(0m, x.ProjectedUpperOverBudgetAmount));

        var requiredReduction = Math.Max(
            centralBalanceShortage,
            centralBudgetOverrun);

        var preventiveMode = false;

        if (requiredReduction <= 0m &&
            riskLevel == ForecastRiskLevel.Warning)
        {
            preventiveMode = true;

            var possibleRisk = Math.Max(
                worstCaseBalanceShortage,
                upperBudgetOverrun);

            requiredReduction = Math.Min(
                possibleRisk,
                totalVariableForecast * 0.20m);
        }

        requiredReduction = Math.Max(0m, requiredReduction);

        if (requiredReduction <= 0m ||
            totalVariableForecast <= 0m)
        {
            return new ForecastRecommendationResult();
        }

        var candidates = categories
            .Where(x =>
                x.SpendingPriority != SpendingPriority.Mandatory &&
                x.ProjectedVariableAmount > 0m)
            .Select(x => new Candidate
            {
                Category = x,
                Score = CalculateScore(x, totalVariableForecast),
                MaximumReduction = CalculateMaximumReduction(x),
                BudgetDrivenAmount = preventiveMode
                    ? Math.Max(0m, x.ProjectedUpperOverBudgetAmount)
                    : Math.Max(0m, x.ProjectedOverBudgetAmount)
            })
            .Where(x => x.MaximumReduction > 0m)
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => x.BudgetDrivenAmount)
            .ThenByDescending(x => x.Category.ProjectedVariableAmount)
            .ToList();

        var allocations = candidates.ToDictionary(
            x => x.Category.CategoryId,
            _ => new Allocation());

        var remaining = requiredReduction;

        // Lượt 1: xử lý trực tiếp phần vượt ngân sách của từng category.
        foreach (var candidate in candidates
                     .Where(x => x.BudgetDrivenAmount > 0m)
                     .OrderByDescending(x => x.BudgetDrivenAmount)
                     .ThenByDescending(x => x.Score))
        {
            if (remaining <= 0m)
                break;

            var amount = Math.Min(
                remaining,
                Math.Min(
                    candidate.MaximumReduction,
                    candidate.BudgetDrivenAmount));

            if (amount <= 0m)
                continue;

            var allocation = allocations[candidate.Category.CategoryId];

            allocation.Amount += amount;
            allocation.HasBudgetReason = true;
            remaining -= amount;
        }

        // Lượt 2: nếu vẫn thiếu, phân bổ theo điểm ưu tiên.
        foreach (var candidate in candidates)
        {
            if (remaining <= 0m)
                break;

            var allocation = allocations[candidate.Category.CategoryId];

            var capacity = Math.Max(
                0m,
                candidate.MaximumReduction - allocation.Amount);

            var amount = Math.Min(
                remaining,
                capacity);

            if (amount <= 0m)
                continue;

            allocation.Amount += amount;
            remaining -= amount;
        }

        var recommendations = new List<ForecastRecommendationDto>();

        foreach (var candidate in candidates)
        {
            var allocation = allocations[candidate.Category.CategoryId];

            if (allocation.Amount <= 0m)
                continue;

            var category = candidate.Category;

            var percent = category.ProjectedVariableAmount > 0m
                ? allocation.Amount /
                  category.ProjectedVariableAmount *
                  100m
                : 0m;

            recommendations.Add(new ForecastRecommendationDto
            {
                CategoryId = category.CategoryId,
                CategoryName = category.CategoryName,
                SpendingPriority = category.SpendingPriority,
                RecommendationScore = decimal.Round(
                    candidate.Score,
                    4,
                    MidpointRounding.AwayFromZero),
                ProjectedVariableAmount =
                    category.ProjectedVariableAmount,
                RecommendedReductionAmount = allocation.Amount,
                RecommendedReductionPercent = Math.Min(
                    100m,
                    percent),
                Reason = BuildReason(
                    category,
                    preventiveMode,
                    allocation.HasBudgetReason)
            });
        }

        var recommended = recommendations.Sum(
            x => x.RecommendedReductionAmount);

        return new ForecastRecommendationResult
        {
            RequiredReductionAmount = requiredReduction,
            RecommendedReductionAmount = recommended,
            UncoveredReductionAmount = Math.Max(
                0m,
                requiredReduction - recommended),
            Recommendations = recommendations
        };
    }

    private static decimal CalculateScore(
        CategoryForecastRiskDto category,
        decimal totalVariableForecast)
    {
        var priorityWeight = category.SpendingPriority switch
        {
            SpendingPriority.Discretionary => 1.00m,
            SpendingPriority.Flexible => 0.70m,
            SpendingPriority.Essential => 0.25m,
            _ => 0m
        };

        var budgetRisk = category.BudgetAmount > 0m
            ? Math.Min(
                1m,
                category.ProjectedUpperOverBudgetAmount /
                category.BudgetAmount)
            : 0m;

        var projectedShare = totalVariableForecast > 0m
            ? Math.Min(
                1m,
                category.ProjectedVariableAmount /
                totalVariableForecast)
            : 0m;

        var recentShare = Math.Min(
            1m,
            Math.Max(0m, category.RecentSpendingShare));

        return priorityWeight *
            (
                0.45m +
                budgetRisk * 0.30m +
                projectedShare * 0.15m +
                recentShare * 0.10m
            );
    }

    private static decimal CalculateMaximumReduction(
        CategoryForecastRiskDto category)
    {
        var maximumPercent = category.SpendingPriority switch
        {
            SpendingPriority.Discretionary => 0.70m,
            SpendingPriority.Flexible => 0.40m,
            SpendingPriority.Essential => 0.15m,
            _ => 0m
        };

        return category.ProjectedVariableAmount * maximumPercent;
    }

    private static string BuildReason(
        CategoryForecastRiskDto category,
        bool preventiveMode,
        bool hasBudgetReason)
    {
        if (hasBudgetReason)
        {
            return preventiveMode
                ? "Kịch bản chi tiêu cao có nguy cơ làm danh mục vượt ngân sách."
                : "Mức chi dự kiến làm danh mục vượt ngân sách hiện tại.";
        }

        return category.SpendingPriority switch
        {
            SpendingPriority.Discretionary =>
                "Đây là nhóm chi tiêu có thể cắt giảm trước để bảo vệ số dư.",
            SpendingPriority.Flexible =>
                "Danh mục có mức linh hoạt cao và có thể điều chỉnh trong ngắn hạn.",
            SpendingPriority.Essential =>
                "Chỉ đề xuất giảm nhẹ vì đây là khoản chi thiết yếu.",
            _ =>
                "Đề xuất điều chỉnh để giảm rủi ro tài chính."
        };
    }

    private sealed class Candidate
    {
        public required CategoryForecastRiskDto Category { get; init; }
        public decimal Score { get; init; }
        public decimal MaximumReduction { get; init; }
        public decimal BudgetDrivenAmount { get; init; }
    }

    private sealed class Allocation
    {
        public decimal Amount { get; set; }
        public bool HasBudgetReason { get; set; }
    }
}
