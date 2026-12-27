using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Application.DTOs.Forecast;
using ExpenseTrackerAPI.Application.Interfaces.User;
using ExpenseTrackerAPI.Domain.Enums;
using ExpenseTrackerAPI.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace ExpenseTrackerAPI.Application.Services;

public static class LoanPlannedExpenses
{
    /// <summary>
    /// Các kỳ trả nợ (khoản đi vay) đến hạn trong khoảng ngày.
    /// Kỳ quá hạn chưa trả được tính vào ngày đầu tiên. Tiền thu hồi từ khoản
    /// cho vay không được tính vì chưa chắc chắn nhận được.
    /// </summary>
    public static async Task<List<KnownPlannedExpenseDto>> GetAsync(
        AppDbContext context,
        ICurrencyService currencyService,
        int userId,
        DateOnly fromDate,
        DateOnly toDate,
        string targetCurrency,
        CancellationToken cancellationToken = default)
    {
        var toUtcExclusive = VietnamTime.StartOfDayUtc(toDate.AddDays(1));

        var rows = await context.RepaymentSchedules
            .AsNoTracking()
            .Where(x =>
                x.Loan!.UserId == userId &&
                !x.Loan.IsLending &&
                (x.Loan.Status == LoanStatus.Active ||
                 x.Loan.Status == LoanStatus.Overdue) &&
                x.Status != RepaymentScheduleStatus.Cancelled &&
                x.TotalAmount > x.PaidTotalAmount &&
                x.DueDate < toUtcExclusive)
            .OrderBy(x => x.DueDate)
            .Select(x => new
            {
                x.LoanId,
                x.Period,
                x.DueDate,
                UnpaidAmount = x.TotalAmount - x.PaidTotalAmount,
                x.Loan!.Currency,
                x.Loan.CounterPartyName
            })
            .ToListAsync(cancellationToken);

        var rates = new Dictionary<string, decimal> { [targetCurrency] = 1m };
        var result = new List<KnownPlannedExpenseDto>();

        foreach (var row in rows)
        {
            var source = row.Currency.Trim().ToUpperInvariant();

            if (!rates.TryGetValue(source, out var rate))
            {
                rate = await currencyService.ConvertAsync(1m, source, targetCurrency);

                if (rate <= 0m)
                    throw new InvalidOperationException(
                        $"Không lấy được tỷ giá {source}/{targetCurrency}.");

                rates[source] = rate;
            }

            var dueDate = VietnamTime.ToDate(row.DueDate);

            result.Add(new KnownPlannedExpenseDto
            {
                LoanId = row.LoanId,
                LoanPeriod = row.Period,
                Name = $"Trả nợ {row.CounterPartyName} (kỳ {row.Period})",
                Date = dueDate < fromDate ? fromDate : dueDate,
                Amount = row.UnpaidAmount * rate,
                Currency = targetCurrency,
                CategoryName = "Khoản vay"
            });
        }

        return result;
    }
}
