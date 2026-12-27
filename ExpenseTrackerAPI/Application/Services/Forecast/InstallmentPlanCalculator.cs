using ExpenseTrackerAPI.Application.DTOs.Forecast;

namespace ExpenseTrackerAPI.Application.Services.Forecast;

/// <summary>
/// Lịch trả cho một món mua trả góp.
///
/// Ngày mua trả tiền trả trước cộng phí chuyển đổi (phần trăm số tiền vay).
/// Các kỳ trả hằng tháng bắt đầu một tháng sau ngày mua. Lãi tính trên dư nợ
/// giảm dần, nên mỗi kỳ trả bằng nhau; lãi 0% thì chia đều. Kỳ cuối bù phần
/// làm tròn để tổng khớp.
/// </summary>
public static class InstallmentPlanCalculator
{
    public static InstallmentPlanDto Build(
        decimal price,
        decimal downPayment,
        int months,
        decimal annualInterestRatePercent,
        decimal feePercent,
        DateOnly purchaseDate,
        Func<decimal, decimal> round)
    {
        if (price <= 0m)
            throw new ArgumentException("Giá phải lớn hơn 0.", "request");

        if (downPayment < 0m || downPayment > price)
        {
            throw new ArgumentException(
                "Tiền trả trước phải từ 0 đến giá món đồ.",
                "request");
        }

        if (months < 0)
            throw new ArgumentException("Số kỳ không hợp lệ.", "request");

        // Trả thẳng: toàn bộ giá vào ngày mua.
        if (months == 0 || downPayment == price)
        {
            var paid = round(price);
            return new InstallmentPlanDto
            {
                Price = paid,
                DownPayment = paid,
                TotalPaid = paid,
                Payments = [new InstallmentPaymentDto { Date = purchaseDate, Amount = paid }]
            };
        }

        var financed = price - downPayment;
        var fee = round(financed * feePercent / 100m);
        var monthlyRate = (double)annualInterestRatePercent / 12d / 100d;

        var exactMonthly = monthlyRate == 0d
            ? financed / months
            : financed * (decimal)(monthlyRate / (1d - Math.Pow(1d + monthlyRate, -months)));

        var monthly = round(exactMonthly);
        var totalInstallments = round(exactMonthly * months);

        var payments = new List<InstallmentPaymentDto>();
        var paidOnPurchase = round(downPayment) + fee;

        if (paidOnPurchase > 0m)
        {
            payments.Add(new InstallmentPaymentDto
            {
                Date = purchaseDate,
                Amount = paidOnPurchase,
                Period = 0
            });
        }

        for (var period = 1; period <= months; period++)
        {
            payments.Add(new InstallmentPaymentDto
            {
                Date = purchaseDate.AddMonths(period),
                Amount = period < months
                    ? monthly
                    : totalInstallments - monthly * (months - 1),
                Period = period
            });
        }

        var totalPaid = payments.Sum(x => x.Amount);

        return new InstallmentPlanDto
        {
            Price = round(price),
            DownPayment = round(downPayment),
            FinancedAmount = round(financed),
            Months = months,
            MonthlyPayment = monthly,
            Fee = fee,
            TotalPaid = totalPaid,
            ExtraCost = totalPaid - round(price),
            Payments = payments
        };
    }
}
