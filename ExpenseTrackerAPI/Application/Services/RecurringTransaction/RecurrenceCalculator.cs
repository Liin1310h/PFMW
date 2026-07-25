using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.Services;

public static class RecurrenceCalculator
{
    public static DateOnly GetFirstOccurrenceOnOrAfter(
        DateOnly startDate,
        DateOnly targetDate,
        RecurringFrequency frequency,
        int interval)
    {
        ValidateInterval(interval);

        if (targetDate <= startDate)
            return startDate;

        return frequency switch
        {
            RecurringFrequency.Daily =>
                GetDailyOccurrence(startDate, targetDate, interval),

            RecurringFrequency.Weekly =>
                GetDailyOccurrence(
                    startDate,
                    targetDate,
                    checked(interval * 7)),

            RecurringFrequency.Monthly =>
                GetMonthlyOccurrence(startDate, targetDate, interval),

            RecurringFrequency.Yearly =>
                GetYearlyOccurrence(startDate, targetDate, interval),

            _ => throw new ArgumentOutOfRangeException(
                nameof(frequency),
                frequency,
                "Chu kỳ định kỳ không hợp lệ.")
        };
    }

    public static DateOnly GetNextOccurrence(
        DateOnly startDate,
        DateOnly currentOccurrence,
        RecurringFrequency frequency,
        int interval)
    {
        ValidateInterval(interval);

        var target = currentOccurrence.AddDays(1);

        return GetFirstOccurrenceOnOrAfter(
            startDate,
            target,
            frequency,
            interval);
    }

    public static IEnumerable<DateOnly> ExpandOccurrences(
        DateOnly startDate,
        DateOnly nextOccurrenceDate,
        DateOnly? endDate,
        DateOnly fromDate,
        DateOnly toDate,
        RecurringFrequency frequency,
        int interval)
    {
        if (fromDate > toDate)
            yield break;

        if (endDate.HasValue &&
            endDate.Value < fromDate)
        {
            yield break;
        }

        var firstTarget = nextOccurrenceDate > fromDate
            ? nextOccurrenceDate
            : fromDate;

        var current = GetFirstOccurrenceOnOrAfter(
            startDate,
            firstTarget,
            frequency,
            interval);

        while (current <= toDate &&
               (!endDate.HasValue ||
                current <= endDate.Value))
        {
            yield return current;

            var next = GetNextOccurrence(
                startDate,
                current,
                frequency,
                interval);

            if (next <= current)
            {
                throw new InvalidOperationException(
                    "Không thể tiến tới lần phát sinh định kỳ tiếp theo.");
            }

            current = next;
        }
    }

    private static DateOnly GetDailyOccurrence(
        DateOnly startDate,
        DateOnly targetDate,
        int stepDays)
    {
        var elapsedDays = targetDate.DayNumber - startDate.DayNumber;

        var occurrenceIndex =
            (elapsedDays + stepDays - 1) / stepDays;

        return startDate.AddDays(
            checked(occurrenceIndex * stepDays));
    }

    private static DateOnly GetMonthlyOccurrence(
        DateOnly startDate,
        DateOnly targetDate,
        int interval)
    {
        var monthDifference =
            (targetDate.Year - startDate.Year) * 12
            + targetDate.Month
            - startDate.Month;

        var occurrenceIndex = Math.Max(
            0,
            monthDifference / interval);

        var candidate = AddMonthsAnchored(
            startDate,
            checked(occurrenceIndex * interval));

        while (candidate < targetDate)
        {
            occurrenceIndex++;

            candidate = AddMonthsAnchored(
                startDate,
                checked(occurrenceIndex * interval));
        }

        return candidate;
    }

    private static DateOnly GetYearlyOccurrence(
        DateOnly startDate,
        DateOnly targetDate,
        int interval)
    {
        var yearDifference =
            targetDate.Year - startDate.Year;

        var occurrenceIndex = Math.Max(
            0,
            yearDifference / interval);

        var candidate = AddYearsAnchored(
            startDate,
            checked(occurrenceIndex * interval));

        while (candidate < targetDate)
        {
            occurrenceIndex++;

            candidate = AddYearsAnchored(
                startDate,
                checked(occurrenceIndex * interval));
        }

        return candidate;
    }

    private static DateOnly AddMonthsAnchored(
        DateOnly anchor,
        int months)
    {
        var monthIndex =
            anchor.Year * 12
            + anchor.Month
            - 1
            + months;

        var year = monthIndex / 12;
        var month = monthIndex % 12 + 1;

        var day = Math.Min(
            anchor.Day,
            DateTime.DaysInMonth(year, month));

        return new DateOnly(year, month, day);
    }

    private static DateOnly AddYearsAnchored(
        DateOnly anchor,
        int years)
    {
        var year = checked(anchor.Year + years);

        var day = Math.Min(
            anchor.Day,
            DateTime.DaysInMonth(year, anchor.Month));

        return new DateOnly(
            year,
            anchor.Month,
            day);
    }

    private static void ValidateInterval(int interval)
    {
        if (interval <= 0)
        {
            throw new ArgumentOutOfRangeException(
                nameof(interval),
                "Khoảng lặp phải lớn hơn 0.");
        }
    }
}
