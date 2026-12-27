using ExpenseTrackerAPI.Application.Services.Forecast;

namespace ExpenseTrackerAPI.Tests;

public sealed class RegularIncomeEstimatorTests
{
    private static readonly DateOnly Today = new(2026, 6, 3);

    private static IncomeEntry Salary(int year, int month, int day, decimal amount)
        => new(new DateOnly(year, month, day), amount, 7, "Lương");

    private static IReadOnlyList<EstimatedIncome> Estimate(
        IEnumerable<IncomeEntry> incomes,
        int horizonDays = 30)
        => RegularIncomeEstimator.Estimate(
            incomes,
            Today,
            Today.AddDays(1),
            Today.AddDays(horizonDays));

    [Fact]
    public void SalaryEveryMonth_IsScheduledOnItsUsualDay()
    {
        var result = Estimate(
        [
            Salary(2026, 3, 10, 8_000_000m),
            Salary(2026, 4, 10, 8_500_000m),
            Salary(2026, 5, 11, 8_000_000m)
        ]);

        var income = Assert.Single(result);
        Assert.Equal(new DateOnly(2026, 6, 10), income.Date);
        // Lấy tháng thấp nhất để thận trọng.
        Assert.Equal(8_000_000m, income.Amount);
        Assert.Equal("Lương", income.Name);
    }

    [Fact]
    public void IncomeInOnlyOneMonth_IsNotRegular()
    {
        Assert.Empty(Estimate([Salary(2026, 5, 10, 8_000_000m)]));
    }

    [Fact]
    public void IncomeAlreadyReceivedThisMonth_IsOnlyCountedNextMonth()
    {
        var result = Estimate(
        [
            Salary(2026, 4, 2, 5_000_000m),
            Salary(2026, 5, 2, 5_000_000m),
            Salary(2026, 6, 2, 5_000_000m)
        ]);

        var income = Assert.Single(result);
        Assert.Equal(new DateOnly(2026, 7, 2), income.Date);
    }

    [Fact]
    public void PayDayPastMonthEnd_MovesToLastDayOfMonth()
    {
        var today = new DateOnly(2026, 2, 1);

        var result = RegularIncomeEstimator.Estimate(
            [
                new IncomeEntry(new DateOnly(2025, 12, 31), 1_000_000m, 3, "Trợ cấp"),
                new IncomeEntry(new DateOnly(2026, 1, 31), 1_000_000m, 3, "Trợ cấp")
            ],
            today,
            today.AddDays(1),
            today.AddDays(30));

        Assert.Equal(new DateOnly(2026, 2, 28), Assert.Single(result).Date);
    }

    [Fact]
    public void LongHorizon_RepeatsEveryMonth()
    {
        var result = Estimate(
        [
            Salary(2026, 4, 15, 8_000_000m),
            Salary(2026, 5, 15, 8_000_000m)
        ],
        horizonDays: 90);

        Assert.Equal(
            new[] { new DateOnly(2026, 6, 15), new DateOnly(2026, 7, 15), new DateOnly(2026, 8, 15) },
            result.Select(x => x.Date));
    }
}
