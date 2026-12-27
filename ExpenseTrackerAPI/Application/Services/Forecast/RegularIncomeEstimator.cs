namespace ExpenseTrackerAPI.Application.Services.Forecast;

public sealed record IncomeEntry(
    DateOnly Date,
    decimal Amount,
    int CategoryId,
    string CategoryName);

public sealed record EstimatedIncome(
    DateOnly Date,
    decimal Amount,
    int CategoryId,
    string Name);

/// <summary>
/// Đoán các khoản thu đều đặn hằng tháng (lương, trợ cấp) từ lịch sử,
/// vì khoản định kỳ hiện chỉ có khoản chi.
///
/// Một danh mục thu được coi là đều đặn khi có thu trong ít nhất 2 của 3 tháng
/// đầy đủ gần nhất. Số tiền lấy tháng thấp nhất để thận trọng, ngày nhận lấy
/// trung vị ngày của khoản thu lớn nhất mỗi tháng.
/// </summary>
public static class RegularIncomeEstimator
{
    public const int LookbackMonths = 3;

    public const int MinimumMonthsWithIncome = 2;

    public static IReadOnlyList<EstimatedIncome> Estimate(
        IEnumerable<IncomeEntry> incomes,
        DateOnly today,
        DateOnly fromDate,
        DateOnly toDate)
    {
        var currentMonth = new DateOnly(today.Year, today.Month, 1);
        var firstMonth = currentMonth.AddMonths(-LookbackMonths);
        var lookbackMonths = Enumerable.Range(0, LookbackMonths)
            .Select(firstMonth.AddMonths)
            .ToList();

        var result = new List<EstimatedIncome>();

        foreach (var category in incomes
                     .Where(x => x.Amount > 0m &&
                                 x.Date >= firstMonth &&
                                 x.Date <= today)
                     .GroupBy(x => x.CategoryId))
        {
            var monthsWithIncome = lookbackMonths
                .Select(month => category
                    .Where(x => SameMonth(x.Date, month))
                    .ToList())
                .Where(entries => entries.Count > 0)
                .ToList();

            if (monthsWithIncome.Count < MinimumMonthsWithIncome)
                continue;

            var amount = monthsWithIncome.Min(
                entries => entries.Sum(x => x.Amount));

            var payDays = monthsWithIncome
                .Select(entries => entries
                    .OrderByDescending(x => x.Amount)
                    .ThenBy(x => x.Date)
                    .First()
                    .Date.Day)
                .OrderBy(day => day)
                .ToList();

            var payDay = payDays[(payDays.Count - 1) / 2];

            var receivedThisMonth = category
                .Where(x => SameMonth(x.Date, currentMonth))
                .Sum(x => x.Amount);

            var name = category
                .OrderByDescending(x => x.Date)
                .First()
                .CategoryName;

            for (var month = currentMonth;
                 month <= toDate;
                 month = month.AddMonths(1))
            {
                // Tháng này đã nhận phần lớn thì không tính lần nữa.
                if (month == currentMonth &&
                    receivedThisMonth >= amount / 2m)
                {
                    continue;
                }

                var day = Math.Min(
                    payDay,
                    DateTime.DaysInMonth(month.Year, month.Month));
                var date = new DateOnly(month.Year, month.Month, day);

                if (date < fromDate || date > toDate)
                    continue;

                result.Add(new EstimatedIncome(
                    date,
                    amount,
                    category.Key,
                    name));
            }
        }

        return result
            .OrderBy(x => x.Date)
            .ThenBy(x => x.Name)
            .ToList();
    }

    private static bool SameMonth(DateOnly date, DateOnly month)
        => date.Year == month.Year && date.Month == month.Month;
}
