using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.DTOs.Forecast.ML;
using ExpenseTrackerAPI.Application.Interfaces;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Application.Options;
using ExpenseTrackerAPI.Application.Services.Forecast;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>Phân bổ dự báo xuống danh mục và so với ngân sách.</summary>
public sealed partial class ForecastAnalysisService
{
    private async Task<CategoryContextResult> BuildCategoryContextAsync(
        int userId,
        string currency,
        DateOnly forecastStart,
        DateOnly forecastEnd,
        int lookbackDays,
        MlForecastResponseDto mlResponse,
        IReadOnlyList<KnownPlannedExpenseDto> plannedExpenses,
        TimeZoneInfo timeZone,
        IDictionary<(string From, string To), decimal> rateCache,
        CancellationToken cancellationToken)
    {
        var periodStarts = GetPeriodStarts(
            forecastStart,
            forecastEnd);

        var earliestPeriodStart = periodStarts.Min();
        var latestPeriodEndExclusive =
            periodStarts.Max().AddMonths(1);

        var recentFrom = forecastStart.AddDays(-lookbackDays);
        var historicalFrom = recentFrom.AddDays(
            -_categoryShareOptions.HistoricalLookbackDays);

        var historicalFromUtc = LocalDateStartToUtc(
            historicalFrom,
            timeZone);

        var recentFromUtc = LocalDateStartToUtc(
            recentFrom,
            timeZone);

        var forecastStartUtc = LocalDateStartToUtc(
            forecastStart,
            timeZone);

        var budgetRangeStartUtc = LocalDateStartToUtc(
            earliestPeriodStart,
            timeZone);

        var budgetRangeEndUtc = LocalDateStartToUtc(
            latestPeriodEndExclusive,
            timeZone);

       var categoryHistoryRows = await _context.Transactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.Type == TransactionType.Expense &&
                x.TransactionDate >= historicalFromUtc &&
                x.TransactionDate < forecastStartUtc &&
                x.LoanId == null &&
                x.UserCategoryId != null &&
                x.UserCategory != null &&
                x.UserCategory.SpendingPriority !=
                    SpendingPriority.Mandatory &&
                x.ForecastTreatment == ForecastTreatment.Normal)
            .Select(x => new MoneyTransactionRow
            {
                TransactionDate = x.TransactionDate,
                Amount = x.Amount,
                Currency = x.Currency,
                ConvertedAmount = x.ConvertedAmount,
                ConvertedCurrency = x.ConvertedCurrency,
                CategoryId = x.UserCategoryId!.Value
            })
            .ToListAsync(cancellationToken);

        var actualBudgetRows = await _context.Transactions
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.Type == TransactionType.Expense &&
                x.TransactionDate >= budgetRangeStartUtc &&
                x.TransactionDate < forecastStartUtc &&
                x.TransactionDate < budgetRangeEndUtc &&
                x.LoanId == null &&
                x.UserCategoryId != null)
            .Select(x => new MoneyTransactionRow
            {
                TransactionDate = x.TransactionDate,
                Amount = x.Amount,
                Currency = x.Currency,
                ConvertedAmount = x.ConvertedAmount,
                ConvertedCurrency = x.ConvertedCurrency,
                CategoryId = x.UserCategoryId!.Value
            })
            .ToListAsync(cancellationToken);

        var budgetRows = await _context.Budgets
            .AsNoTracking()
            .Where(x =>
                periodStarts.Contains(x.PeriodStart) &&
                // Amount = 0 nghĩa là ngân sách đã bị tắt trong tháng.
                x.Amount > 0m &&
                _context.UserCategories.Any(category =>
                    category.Id == x.UserCategoryId &&
                    category.UserId == userId))
            .Select(x => new BudgetRow
            {
                CategoryId = x.UserCategoryId,
                PeriodStart = x.PeriodStart,
                Amount = x.Amount,
                Currency = x.Currency
            })
            .ToListAsync(cancellationToken);

        var candidateCategoryIds = categoryHistoryRows
            .Select(x => x.CategoryId)
            .Concat(actualBudgetRows.Select(x => x.CategoryId))
            .Concat(budgetRows.Select(x => x.CategoryId))
            .Concat(plannedExpenses.Select(x => x.CategoryId))
            .Distinct()
            .ToArray();

        if (candidateCategoryIds.Length == 0)
        {
            return new CategoryContextResult
            {
                Categories = []
            };
        }

        // Lấy toàn bộ cây danh mục chi để biết quan hệ cha - con.
        var categories = await _context.UserCategories
            .AsNoTracking()
            .Where(x =>
                x.UserId == userId &&
                x.Type == CategoryType.Expense)
            .Select(x => new CategoryRow
            {
                Id = x.Id,
                Name = x.Name,
                ParentCategoryId = x.ParentCategoryId,
                IsArchived = x.IsArchived,
                SpendingPriority = x.SpendingPriority
            })
            .ToDictionaryAsync(
                x => x.Id,
                cancellationToken);

        // Danh mục cha không nhận giao dịch trực tiếp; ngân sách của nó
        // được xử lý theo nhánh ở cuối hàm.
        var parentCategoryIds = categories.Values
            .Where(x =>
                x.ParentCategoryId.HasValue &&
                !x.IsArchived)
            .Select(x => x.ParentCategoryId!.Value)
            .ToHashSet();

        var recentByCategory = new Dictionary<int, decimal>();
        var historicalByCategory = new Dictionary<int, decimal>();
        var recentActiveDatesByCategory =
            new Dictionary<int, HashSet<DateOnly>>();

        foreach (var row in categoryHistoryRows)
        {
            var converted = await ConvertTransactionAmountAsync(
                row,
                currency,
                rateCache);

            if (row.TransactionDate >= recentFromUtc)
            {
                recentByCategory[row.CategoryId] =
                    recentByCategory.GetValueOrDefault(row.CategoryId)
                    + converted;

                var localDateTime = TimeZoneInfo.ConvertTimeFromUtc(
                    EnsureUtc(row.TransactionDate),
                    timeZone);

                var localDate = DateOnly.FromDateTime(localDateTime);

                if (!recentActiveDatesByCategory.TryGetValue(
                        row.CategoryId,
                        out var activeDates))
                {
                    activeDates = [];
                    recentActiveDatesByCategory[row.CategoryId] =
                        activeDates;
                }

                activeDates.Add(localDate);
            }
            else
            {
                historicalByCategory[row.CategoryId] =
                    historicalByCategory.GetValueOrDefault(row.CategoryId)
                    + converted;
            }
        }

        var recentActiveDaysByCategory =
            recentActiveDatesByCategory.ToDictionary(
                x => x.Key,
                x => x.Value.Count);

        var eligibleCategoryIds = candidateCategoryIds
            .Where(id =>
                categories.TryGetValue(id, out var category) &&
                !parentCategoryIds.Contains(id) &&
                category.SpendingPriority != SpendingPriority.Mandatory)
            .ToArray();

        var shares = CategoryShareSmoothingCalculator.Calculate(
            eligibleCategoryIds,
            recentByCategory,
            historicalByCategory,
            recentActiveDaysByCategory,
            _categoryShareOptions.SmoothingDays);

        var actualByCategoryPeriod =
            new Dictionary<(int CategoryId, DateOnly PeriodStart), decimal>();

        foreach (var row in actualBudgetRows)
        {
            var converted = await ConvertTransactionAmountAsync(
                row,
                currency,
                rateCache);

            var local = TimeZoneInfo.ConvertTimeFromUtc(
                EnsureUtc(row.TransactionDate),
                timeZone);

            var periodStart = new DateOnly(
                local.Year,
                local.Month,
                1);

            var key = (row.CategoryId, periodStart);

            actualByCategoryPeriod[key] =
                actualByCategoryPeriod.GetValueOrDefault(key)
                + converted;
        }

        var convertedBudgets =
            new Dictionary<(int CategoryId, DateOnly PeriodStart), decimal>();

        foreach (var budget in budgetRows)
        {
            var converted = await ConvertSimpleAmountAsync(
                budget.Amount,
                budget.Currency,
                currency,
                rateCache);

            convertedBudgets[
                (budget.CategoryId, budget.PeriodStart)] = converted;
        }

        var variableByPeriod = mlResponse.Forecasts
            .GroupBy(x => new DateOnly(
                x.Date.Year,
                x.Date.Month,
                1))
            .ToDictionary(
                x => x.Key,
                x => new PeriodVariableAmount
                {
                    Central = x.Sum(p => p.Amount),
                    Upper = x.Sum(p => p.UpperAmount)
                });

        var plannedByCategoryPeriod = plannedExpenses
            .GroupBy(x => new
            {
                x.CategoryId,
                PeriodStart = new DateOnly(
                    x.Date.Year,
                    x.Date.Month,
                    1)
            })
            .ToDictionary(
                group => (
                    group.Key.CategoryId,
                    group.Key.PeriodStart),
                group => group.Sum(x => x.Amount));

        var plannedByCategory = plannedExpenses
            .GroupBy(x => x.CategoryId)
            .ToDictionary(
                group => group.Key,
                group => group.Sum(x => x.Amount));

        var result = new List<CategoryForecastRiskDto>();

        foreach (var categoryId in candidateCategoryIds)
        {
            if (!categories.TryGetValue(categoryId, out var category) ||
                parentCategoryIds.Contains(categoryId))
            {
                continue;
            }

            shares.TryGetValue(categoryId, out var shareInfo);
            var allocationShare = shareInfo?.AllocationShare ?? 0m;

            var periods = new List<CategoryBudgetPeriodRiskDto>();

            foreach (var periodStart in periodStarts)
            {
                if (!convertedBudgets.TryGetValue(
                        (categoryId, periodStart),
                        out var budgetAmount))
                {
                    continue;
                }

                var actual = actualByCategoryPeriod.GetValueOrDefault(
                    (categoryId, periodStart));

                var variable =
                    variableByPeriod.TryGetValue(
                        periodStart,
                        out var foundVariable)
                        ? foundVariable
                        : new PeriodVariableAmount();

                var projectedVariable =
                    variable.Central * allocationShare;

                var projectedVariableUpper =
                    variable.Upper * allocationShare;

                var planned =
                    plannedByCategoryPeriod.GetValueOrDefault(
                        (categoryId, periodStart));

                var projectedPeriodTotal =
                    actual + projectedVariable + planned;

                var projectedUpperPeriodTotal =
                    actual + projectedVariableUpper + planned;

                periods.Add(new CategoryBudgetPeriodRiskDto
                {
                    PeriodStart = periodStart,
                    BudgetAmount = RoundMoney(
                        currency,
                        budgetAmount),
                    ActualSpentAmount = RoundMoney(
                        currency,
                        actual),
                    ProjectedVariableAmount = RoundMoney(
                        currency,
                        projectedVariable),
                    ProjectedVariableUpperAmount = RoundMoney(
                        currency,
                        projectedVariableUpper),
                    KnownPlannedAmount = RoundMoney(
                        currency,
                        planned),
                    ProjectedPeriodTotal = RoundMoney(
                        currency,
                        projectedPeriodTotal),
                    ProjectedUpperPeriodTotal = RoundMoney(
                        currency,
                        projectedUpperPeriodTotal),
                    OverBudgetAmount = RoundMoney(
                        currency,
                        Math.Max(
                            0m,
                            projectedPeriodTotal - budgetAmount)),
                    UpperOverBudgetAmount = RoundMoney(
                        currency,
                        Math.Max(
                            0m,
                            projectedUpperPeriodTotal - budgetAmount))
                });
            }

            var projectedVariableTotal =
                mlResponse.TotalAmount * allocationShare;

            var projectedVariableUpperTotal =
                mlResponse.TotalUpperAmount * allocationShare;

            var categoryKnownPlanned =
                plannedByCategory.GetValueOrDefault(categoryId);

            result.Add(new CategoryForecastRiskDto
            {
                CategoryId = category.Id,
                CategoryName = category.Name,
                SpendingPriority = category.SpendingPriority,
                RecentSpendingAmount = RoundMoney(
                    currency,
                    shareInfo?.RecentAmount ?? 0m),
                RecentSpendingShare = decimal.Round(
                    shareInfo?.RecentShare ?? 0m,
                    4,
                    MidpointRounding.AwayFromZero),
                HistoricalSpendingAmount = RoundMoney(
                    currency,
                    shareInfo?.HistoricalAmount ?? 0m),
                HistoricalSpendingShare = decimal.Round(
                    shareInfo?.HistoricalShare ?? 0m,
                    4,
                    MidpointRounding.AwayFromZero),
                RecentActiveDayCount =
                    shareInfo?.RecentActiveDayCount ?? 0,
                RecentShareWeight = decimal.Round(
                    shareInfo?.RecentWeight ?? 0m,
                    4,
                    MidpointRounding.AwayFromZero),
                AllocationShare = decimal.Round(
                    allocationShare,
                    4,
                    MidpointRounding.AwayFromZero),
                ProjectedVariableAmount = RoundMoney(
                    currency,
                    projectedVariableTotal),
                ProjectedVariableUpperAmount = RoundMoney(
                    currency,
                    projectedVariableUpperTotal),
                KnownPlannedAmount = RoundMoney(
                    currency,
                    categoryKnownPlanned),
                ProjectedTotalAmount = RoundMoney(
                    currency,
                    projectedVariableTotal +
                    categoryKnownPlanned),
                HasBudget = periods.Count > 0,
                BudgetAmount = RoundMoney(
                    currency,
                    periods.Sum(x => x.BudgetAmount)),
                ActualSpentInBudgetPeriods = RoundMoney(
                    currency,
                    periods.Sum(x => x.ActualSpentAmount)),
                ProjectedOverBudgetAmount = RoundMoney(
                    currency,
                    periods.Sum(x => x.OverBudgetAmount)),
                ProjectedUpperOverBudgetAmount = RoundMoney(
                    currency,
                    periods.Sum(x => x.UpperOverBudgetAmount)),
                BudgetPeriods = periods
            });
        }

        ApplyParentBudgets();

        return new CategoryContextResult
        {
            TotalBudgetAmount = CalculateTotalBudget(),
            Categories = result
                .OrderByDescending(x => x.SpendingPriority)
                .ThenByDescending(x => x.ProjectedVariableAmount)
                .ToList()
        };

        void ApplyParentBudgets()
        {
            foreach (var parentId in parentCategoryIds)
            {
                // Cùng phạm vi với BudgetService: cha và các con chưa lưu trữ.
                var children = result
                    .Where(x =>
                        categories[x.CategoryId].ParentCategoryId == parentId &&
                        !categories[x.CategoryId].IsArchived)
                    .ToList();

                foreach (var periodStart in periodStarts)
                {
                    if (!convertedBudgets.TryGetValue(
                            (parentId, periodStart),
                            out var parentBudget))
                    {
                        continue;
                    }

                    var variable =
                        variableByPeriod.GetValueOrDefault(periodStart)
                        ?? new PeriodVariableAmount();

                    // Giao dịch cũ có thể còn gắn trực tiếp vào danh mục cha.
                    var fixedAmount =
                        actualByCategoryPeriod.GetValueOrDefault(
                            (parentId, periodStart)) +
                        plannedByCategoryPeriod.GetValueOrDefault(
                            (parentId, periodStart)) +
                        children.Sum(x =>
                            actualByCategoryPeriod.GetValueOrDefault(
                                (x.CategoryId, periodStart)) +
                            plannedByCategoryPeriod.GetValueOrDefault(
                                (x.CategoryId, periodStart)));

                    var branchShare = children.Sum(x =>
                        shares.TryGetValue(x.CategoryId, out var share)
                            ? share.AllocationShare
                            : 0m);

                    var central = AllocateToChildren(
                        fixedAmount + variable.Central * branchShare,
                        x => x.OverBudgetAmount,
                        x => x.ProjectedVariableAmount);

                    var upper = AllocateToChildren(
                        fixedAmount + variable.Upper * branchShare,
                        x => x.UpperOverBudgetAmount,
                        x => x.ProjectedVariableUpperAmount);

                    foreach (var child in children)
                    {
                        child.ProjectedOverBudgetAmount += RoundMoney(
                            currency,
                            central.GetValueOrDefault(child.CategoryId));

                        child.ProjectedUpperOverBudgetAmount += RoundMoney(
                            currency,
                            upper.GetValueOrDefault(child.CategoryId));
                    }

                    IReadOnlyDictionary<int, decimal> AllocateToChildren(
                        decimal branchTotal,
                        Func<CategoryBudgetPeriodRiskDto, decimal> periodOverrun,
                        Func<CategoryForecastRiskDto, decimal> projected)
                    {
                        return ParentBudgetAllocator.AllocateExcess(
                            Math.Max(0m, branchTotal - parentBudget),
                            children
                                .Select(x => new ChildOverrun(
                                    x.CategoryId,
                                    x.BudgetPeriods
                                        .Where(p => p.PeriodStart == periodStart)
                                        .Sum(periodOverrun),
                                    projected(x)))
                                .ToList());
                    }
                }
            }
        }

        // Nhánh có ngân sách cha thì chỉ tính ngân sách cha.
        decimal CalculateTotalBudget()
        {
            return convertedBudgets
                .Where(x =>
                {
                    var (categoryId, periodStart) = x.Key;

                    return !categories.TryGetValue(categoryId, out var category) ||
                           !category.ParentCategoryId.HasValue ||
                           !convertedBudgets.ContainsKey(
                               (category.ParentCategoryId.Value, periodStart));
                })
                .Sum(x => x.Value);
        }
    }
}
