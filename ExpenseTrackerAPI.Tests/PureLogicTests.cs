using System.Reflection;
using System.Text.Json;
using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Services;
using ExpenseTrackerAPI.Application.Services.Forecast;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Tests;

public sealed class PureLogicTests
{
    /// <summary>Không có fallback policy nên quên [Authorize] là endpoint công khai.</summary>
    [Fact]
    public void EveryController_RequiresLogin_ExceptPublicOnes()
    {
        string[] publicControllers = ["AuthController", "CurrencyController"];

        var unprotected = typeof(AppDbContext).Assembly.GetTypes()
            .Where(x => !x.IsAbstract && typeof(ControllerBase).IsAssignableFrom(x))
            .Where(x => x.GetCustomAttribute<AuthorizeAttribute>() == null)
            .Select(x => x.Name)
            .Except(publicControllers);

        Assert.Empty(unprotected);
    }

    [Fact]
    public void LoanRequest_ReadsCurrencyFromJson()
    {
        var request = JsonSerializer.Deserialize<LoanRequest>(
            """{"currency":"USD","counterPartyName":"An","principalAmount":1,"accountId":1,"isLending":false}""",
            new JsonSerializerOptions(JsonSerializerDefaults.Web));

        Assert.Equal("USD", request!.Currency);
    }

    [Fact]
    public void VietnamDay_StartsAt17hUtcOfPreviousDay()
    {
        var start = new DateTime(2026, 6, 4, 17, 0, 0, DateTimeKind.Utc);

        Assert.Equal(start, VietnamTime.StartOfDayUtc(new DateOnly(2026, 6, 5)));
        Assert.Equal(new DateOnly(2026, 6, 5), VietnamTime.ToDate(start));
        Assert.Equal(new DateOnly(2026, 6, 4), VietnamTime.ToDate(start.AddSeconds(-1)));
    }

    [Fact]
    public void MonthlyRecurrence_KeepsAnchorDayAfterShortMonth()
    {
        var start = new DateOnly(2026, 1, 31);

        var dates = RecurrenceCalculator.ExpandOccurrences(
            start, start, null, start, new DateOnly(2026, 4, 30),
            RecurringFrequency.Monthly, 1);

        Assert.Equal(
            [start, new(2026, 2, 28), new(2026, 3, 31), new(2026, 4, 30)],
            dates);
    }

    [Fact]
    public void CategoryShares_SumToOne()
    {
        var shares = CategoryShareSmoothingCalculator.Calculate(
            [1, 2, 3],
            new Dictionary<int, decimal> { [1] = 700m, [2] = 300m },
            new Dictionary<int, decimal> { [1] = 100m, [3] = 900m },
            new Dictionary<int, int> { [1] = 10, [2] = 3 },
            7);

        Assert.InRange(shares.Values.Sum(x => x.AllocationShare), 0.9999m, 1.0001m);
    }

    [Fact]
    public void ParentExcess_IsOnlyThePartChildrenDoNotCover()
    {
        var result = ParentBudgetAllocator.AllocateExcess(
            500m, [new ChildOverrun(1, 200m, 300m), new ChildOverrun(2, 0m, 100m)]);

        Assert.Equal(225m, result[1]);
        Assert.Equal(75m, result[2]);
        Assert.Empty(ParentBudgetAllocator.AllocateExcess(
            100m, [new ChildOverrun(1, 200m, 300m)]));
    }

    [Fact]
    public void ParentExcess_WithoutForecast_IsSplitEvenly()
    {
        var result = ParentBudgetAllocator.AllocateExcess(
            100m, [new(1, 0m, 0m), new(2, 0m, 0m), new(3, 0m, 0m)]);

        Assert.Equal(100m, result.Values.Sum());
    }

    [Fact]
    public void Recommendations_NeverCutMandatorySpending()
    {
        var result = new ForecastRecommendationEngine().BuildRecommendations(
            ForecastRiskLevel.Critical, 1_000m, 1_000m,
            [
                Category(1, SpendingPriority.Mandatory),
                Category(2, SpendingPriority.Essential),
                Category(3, SpendingPriority.Discretionary)
            ],
            3_000m);

        Assert.DoesNotContain(result.Recommendations, x => x.CategoryId == 1);
        Assert.Equal(700m,
            result.Recommendations.Single(x => x.CategoryId == 3).RecommendedReductionAmount);
        Assert.Equal(150m,
            result.Recommendations.Single(x => x.CategoryId == 2).RecommendedReductionAmount);
        Assert.Equal(150m, result.UncoveredReductionAmount);

        static CategoryForecastRiskDto Category(int id, SpendingPriority priority) => new()
        {
            CategoryId = id,
            SpendingPriority = priority,
            ProjectedVariableAmount = 1_000m
        };
    }
}
