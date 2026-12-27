using ExpenseTrackerAPI.Application.Services.Forecast;

namespace ExpenseTrackerAPI.Tests;

public sealed class InstallmentPlanCalculatorTests
{
    private static readonly DateOnly Bought = new(2027, 1, 10);

    private static decimal Vnd(decimal amount)
        => decimal.Round(amount, 0, MidpointRounding.AwayFromZero);

    [Fact]
    public void ZeroInterest_SplitsEvenlyAfterDownPayment()
    {
        var plan = InstallmentPlanCalculator.Build(
            15_000_000m, 3_000_000m, 12, 0m, 0m, Bought, Vnd);

        Assert.Equal(12_000_000m, plan.FinancedAmount);
        Assert.Equal(1_000_000m, plan.MonthlyPayment);
        Assert.Equal(13, plan.Payments.Count);
        Assert.Equal(3_000_000m, plan.Payments[0].Amount);
        Assert.Equal(Bought, plan.Payments[0].Date);
        Assert.Equal(new DateOnly(2027, 2, 10), plan.Payments[1].Date);
        Assert.Equal(new DateOnly(2028, 1, 10), plan.Payments[^1].Date);
        Assert.Equal(15_000_000m, plan.TotalPaid);
        Assert.Equal(0m, plan.ExtraCost);
    }

    [Fact]
    public void ConversionFee_IsPaidOnPurchaseDayAndCountsAsExtraCost()
    {
        var plan = InstallmentPlanCalculator.Build(
            15_000_000m, 3_000_000m, 12, 0m, 2m, Bought, Vnd);

        Assert.Equal(240_000m, plan.Fee);
        Assert.Equal(3_240_000m, plan.Payments[0].Amount);
        Assert.Equal(240_000m, plan.ExtraCost);
    }

    [Fact]
    public void Interest_UsesEqualPaymentsOnDecliningBalance()
    {
        // 12 triệu, 24%/năm (2%/tháng), 12 kỳ: mỗi kỳ khoảng 1.134.715.
        var plan = InstallmentPlanCalculator.Build(
            12_000_000m, 0m, 12, 24m, 0m, Bought, Vnd);

        Assert.Equal(1_134_715m, plan.MonthlyPayment);
        Assert.Equal(12, plan.Payments.Count);
        Assert.InRange(plan.ExtraCost, 1_616_000m, 1_617_000m);
        Assert.Equal(plan.TotalPaid, plan.Payments.Sum(x => x.Amount));
    }

    [Fact]
    public void RoundingRemainder_GoesToLastPayment()
    {
        var plan = InstallmentPlanCalculator.Build(
            10_000_000m, 0m, 3, 0m, 0m, Bought, Vnd);

        Assert.Equal(new[] { 3_333_333m, 3_333_333m, 3_333_334m },
            plan.Payments.Select(x => x.Amount));
        Assert.Equal(10_000_000m, plan.TotalPaid);
    }

    [Fact]
    public void ZeroMonths_IsPaidInFullOnPurchaseDay()
    {
        var plan = InstallmentPlanCalculator.Build(
            5_000_000m, 0m, 0, 0m, 0m, Bought, Vnd);

        var payment = Assert.Single(plan.Payments);
        Assert.Equal(5_000_000m, payment.Amount);
        Assert.Equal(Bought, payment.Date);
    }

    [Fact]
    public void DownPaymentAbovePrice_IsRejected()
    {
        Assert.Throws<ArgumentException>(() => InstallmentPlanCalculator.Build(
            5_000_000m, 6_000_000m, 12, 0m, 0m, Bought, Vnd));
    }
}
