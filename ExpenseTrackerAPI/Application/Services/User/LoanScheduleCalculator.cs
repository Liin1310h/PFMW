using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;

namespace ExpenseTrackerAPI.Application.Services;

/// <summary>
/// Tính lãi và sinh lịch trả nợ. Không truy cập cơ sở dữ liệu.
/// </summary>
public static class LoanScheduleCalculator
{
    /// <summary>
    /// !Chuẩn hoá kỳ hạn về tháng
    /// </summary>
    /// <param name="duration"></param>
    /// <param name="durationUnit"></param>
    /// <returns></returns>
    public static int ResolveDurationMonths(int duration, DurationUnit durationUnit)
    {
        if (duration <= 0)
            throw new Exception("Kỳ hạn vay phải lớn hơn 0.");

        var unit = durationUnit;
        return unit switch
        {
            DurationUnit.Month => duration,
            DurationUnit.Year => duration * 12,
            DurationUnit.Day => 1,
            _ => throw new Exception("Đơn vị kỳ hạn không hợp lệ.")
        };
    }

    /// <summary>
    /// Hàm tính dueDate
    /// </summary>
    /// <param name="startDate"></param>
    /// <param name="duration"></param>
    /// <param name="durationUnit"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    public static DateTime CalculateDueDate(DateTime startDate, int duration, DurationUnit durationUnit)
    {
        if (duration <= 0)
            throw new Exception("Kỳ hạn vay phải lớn hơn 0.");

        return durationUnit switch
        {
            DurationUnit.Day => startDate.AddDays(duration),
            DurationUnit.Month => AddVietnamMonths(startDate, duration),
            DurationUnit.Year => AddVietnamMonths(startDate, duration * 12),
            _ => throw new Exception("Đơn vị kỳ hạn không hợp lệ.")
        };
    }

    /// <summary>
    /// !Tạo kế hoạch trả nợ tuỳ vào loại lãi suất và kỳ hạn đã chọn
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    /// <returns></returns>
    public static List<RepaymentSchedule> GenerateRepaymentSchedules(Loan loan, int durationMonths)
    {
        return loan.RepaymentMethod switch
        {
            RepaymentMethod.NoInterest => GenerateNoInterestSchedule(loan),
            RepaymentMethod.SinglePayment => GenerateSinglePaymentSchedule(loan, durationMonths),
            RepaymentMethod.FlatRateInstallment => GenerateFlatRateInstallmentSchedule(loan, durationMonths),
            RepaymentMethod.EqualPrincipal => GenerateEqualPrincipalSchedule(loan, durationMonths),
            RepaymentMethod.EqualPayment => GenerateEqualPaymentSchedule(loan, durationMonths),
            RepaymentMethod.InterestOnly => GenerateInterestOnlySchedule(loan, durationMonths),
            _ => throw new Exception("Phương thức trả nợ không hợp lệ.")
        };
    }

    /// <summary>
    /// !Build schedule khi không có lãi
    /// </summary>
    /// <param name="loan"></param>
    private static List<RepaymentSchedule> GenerateNoInterestSchedule(Loan loan)
    {
        var schedules = new List<RepaymentSchedule>();
        var periodStart = loan.StartDate;
        var periodEnd = loan.DueDate;

        var schedule = CreateSchedule(
            loan: loan,
            period: 1,
            periodStart: periodStart,
            periodEnd: periodEnd,
            openingPrincipal: loan.PrincipalAmount,
            principal: loan.PrincipalAmount,
            interest: 0,
            fee: 0,
            penalty: 0
        );

        schedules.Add(schedule);

        return schedules;
    }

    /// <summary>
    /// !Trả 1 lần cuối kỳ
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    private static List<RepaymentSchedule> GenerateSinglePaymentSchedule(Loan loan, int durationMonths)
    {
        var schedules = new List<RepaymentSchedule>();
        var periodStart = loan.StartDate;
        var periodEnd = loan.DueDate;

        var interest = CalculateSinglePaymentInterest(
            loan,
            loan.PrincipalAmount,
            periodStart,
            periodEnd,
            durationMonths
        );

        var schedule = CreateSchedule(
            loan: loan,
            period: 1,
            periodStart: periodStart,
            periodEnd: periodEnd,
            openingPrincipal: loan.PrincipalAmount,
            principal: loan.PrincipalAmount,
            interest: interest,
            fee: 0,
            penalty: 0
        );

        schedules.Add(schedule);

        return schedules;
    }

    /// <summary>
    /// !Trả góp lãi phẳng
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    private static List<RepaymentSchedule> GenerateFlatRateInstallmentSchedule(Loan loan, int durationMonths)
    {
        var schedules = new List<RepaymentSchedule>();
        var monthlyPrincipal = RoundMoney(loan.PrincipalAmount / durationMonths);
        var remaining = loan.PrincipalAmount;

        var previousPeriodEnd = loan.StartDate;

        for (int period = 1; period <= durationMonths; period++)
        {
            var periodStart = previousPeriodEnd;
            var periodEnd = GetPeriodEndDate(loan, period);

            var openingPrincipal = remaining;

            var principal = period == durationMonths
                ? openingPrincipal
                : monthlyPrincipal;

            var interest = CalculateFlatRateInterestForPeriod(
                loan,
                loan.PrincipalAmount,
                periodStart,
                periodEnd
            );

            var schedule = CreateSchedule(
                loan: loan,
                period: period,
                periodStart: periodStart,
                periodEnd: periodEnd,
                openingPrincipal: openingPrincipal,
                principal: principal,
                interest: interest,
                fee: 0,
                penalty: 0
            );

            schedules.Add(schedule);

            remaining = schedule.ClosingPrincipalBalance;
            previousPeriodEnd = periodEnd;
        }

        return schedules;
    }

    /// <summary>
    /// !Gốc đều, lãi dư nợ giảm dần
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    private static List<RepaymentSchedule> GenerateEqualPrincipalSchedule(Loan loan, int durationMonths)
    {
        var schedules = new List<RepaymentSchedule>();
        var monthlyPrincipal = RoundMoney(loan.PrincipalAmount / durationMonths);
        var remaining = loan.PrincipalAmount;

        var previousPeriodEnd = loan.StartDate;

        for (int period = 1; period <= durationMonths; period++)
        {
            var periodStart = previousPeriodEnd;
            var periodEnd = GetPeriodEndDate(loan, period);

            var openingPrincipal = remaining;

            var principal = period == durationMonths
                ? openingPrincipal
                : monthlyPrincipal;

            var interest = CalculateInterestForPeriod(
                loan,
                openingPrincipal,
                periodStart,
                periodEnd
            );

            var schedule = CreateSchedule(
                loan: loan,
                period: period,
                periodStart: periodStart,
                periodEnd: periodEnd,
                openingPrincipal: openingPrincipal,
                principal: principal,
                interest: interest,
                fee: 0,
                penalty: 0
            );

            schedules.Add(schedule);

            remaining = schedule.ClosingPrincipalBalance;
            previousPeriodEnd = periodEnd;
        }

        return schedules;
    }

    /// <summary>
    /// !Trả góp đều (mỗi tháng 1 số tiền)
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    /// <exception cref="Exception"></exception>
    private static List<RepaymentSchedule> GenerateEqualPaymentSchedule(Loan loan, int durationMonths)
    {
        var schedules = new List<RepaymentSchedule>();
        var periodRate = GetMonthlyRate(loan);
        var remaining = loan.PrincipalAmount;

        decimal fixedPayment;

        if (periodRate == 0)
        {
            fixedPayment = RoundMoney(loan.PrincipalAmount / durationMonths);
        }
        else
        {
            var factor = Pow(1 + periodRate, durationMonths);

            fixedPayment = RoundMoney(
                loan.PrincipalAmount * periodRate * factor / (factor - 1)
            );
        }

        var previousPeriodEnd = loan.StartDate;

        for (int period = 1; period <= durationMonths; period++)
        {
            var periodStart = previousPeriodEnd;
            var periodEnd = GetPeriodEndDate(loan, period);

            var openingPrincipal = remaining;

            var interest = CalculateInterestForPeriod(
                loan,
                openingPrincipal,
                periodStart,
                periodEnd
            );

            decimal principal;

            if (period == durationMonths)
            {
                principal = openingPrincipal;
                fixedPayment = principal + interest;
            }
            else
            {
                principal = fixedPayment - interest;

                if (principal <= 0)
                    throw new Exception("Tiền trả mỗi kỳ không đủ để thanh toán phần lãi.");
            }

            var schedule = CreateSchedule(
                loan: loan,
                period: period,
                periodStart: periodStart,
                periodEnd: periodEnd,
                openingPrincipal: openingPrincipal,
                principal: principal,
                interest: interest,
                fee: 0,
                penalty: 0
            );

            schedules.Add(schedule);

            remaining = schedule.ClosingPrincipalBalance;
            previousPeriodEnd = periodEnd;
        }

        return schedules;
    }

    /// <summary>
    /// !Trả lãi hằng tháng, cuối kỳ trả gốc
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="durationMonths"></param>
    private static List<RepaymentSchedule> GenerateInterestOnlySchedule(Loan loan, int durationMonths)
    {
        var schedules = new List<RepaymentSchedule>();
        var remaining = loan.PrincipalAmount;
        var previousPeriodEnd = loan.StartDate;

        for (int period = 1; period <= durationMonths; period++)
        {
            var periodStart = previousPeriodEnd;
            var periodEnd = GetPeriodEndDate(loan, period);

            var openingPrincipal = remaining;

            var principal = period == durationMonths
                ? openingPrincipal
                : 0;

            var interest = CalculateInterestForPeriod(
                loan,
                openingPrincipal,
                periodStart,
                periodEnd
            );

            var schedule = CreateSchedule(
                loan: loan,
                period: period,
                periodStart: periodStart,
                periodEnd: periodEnd,
                openingPrincipal: openingPrincipal,
                principal: principal,
                interest: interest,
                fee: 0,
                penalty: 0
            );

            schedules.Add(schedule);

            remaining = schedule.ClosingPrincipalBalance;
            previousPeriodEnd = periodEnd;
        }

        return schedules;
    }

    /// <summary>
    /// !Hàm tạo 1 dòng schedule
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="period"></param>
    /// <param name="periodStart"></param>
    /// <param name="periodEnd"></param>
    /// <param name="openingPrincipal"></param>
    /// <param name="principal"></param>
    /// <param name="interest"></param>
    /// <param name="fee"></param>
    /// <param name="penalty"></param>
    /// <returns></returns>
    private static RepaymentSchedule CreateSchedule(Loan loan, int period, DateTime periodStart, DateTime periodEnd, decimal openingPrincipal, decimal principal, decimal interest, decimal fee, decimal penalty)
    {
        openingPrincipal = RoundMoney(openingPrincipal);
        principal = RoundMoney(principal);
        interest = RoundMoney(interest);
        fee = RoundMoney(fee);
        penalty = RoundMoney(penalty);

        if (principal > openingPrincipal)
            principal = openingPrincipal;

        var closingPrincipal = RoundMoney(openingPrincipal - principal);

        if (closingPrincipal < 0)
            closingPrincipal = 0;

        var totalAmount = RoundMoney(principal + interest + fee + penalty);

        return new RepaymentSchedule
        {
            LoanId = loan.Id,
            Period = period,

            PeriodStartDate = periodStart,
            PeriodEndDate = periodEnd,
            InterestDays = CalculateInterestDays(periodStart, periodEnd),

            OpeningPrincipalBalance = openingPrincipal,

            PrincipalAmount = principal,
            InterestAmount = interest,
            FeeAmount = fee,
            PenaltyAmount = penalty,

            TotalAmount = totalAmount,

            ClosingPrincipalBalance = closingPrincipal,

            DueDate = periodEnd,

            Status = RepaymentScheduleStatus.Pending,
            IsPaid = false,
            PaidDate = null,

            PaidPrincipalAmount = 0,
            PaidInterestAmount = 0,
            PaidFeeAmount = 0,
            PaidPenaltyAmount = 0,
            PaidTotalAmount = 0
        };
    }

    /// <summary>
    /// !Tính ngày kết thúc kỳ
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="period"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    public static DateTime GetPeriodEndDate(Loan loan, int period)
    {
        if (period <= 0)
            throw new Exception("Kỳ trả nợ không hợp lệ.");

        if (loan.PaymentDayOfMonth.HasValue)
        {
            return GetMonthlyDueDate(
                loan.StartDate,
                period,
                loan.PaymentDayOfMonth.Value
            );
        }

        return AddVietnamMonths(loan.StartDate, period);
    }

    /// <summary>
    /// Cộng tháng theo lịch Việt Nam. Cộng trực tiếp trên UTC sẽ lệch ngày
    /// vì 00:00 giờ Việt Nam là 17:00 UTC của ngày hôm trước.
    /// </summary>
    private static DateTime AddVietnamMonths(DateTime utcDate, int months)
    {
        return VietnamTime.ToUtc(VietnamTime.FromUtc(utcDate).AddMonths(months));
    }

    /// <summary>
    /// !Ngày trả nợ theo ngày trong tháng 
    /// </summary>
    /// <param name="startDate"></param>
    /// <param name="period"></param>
    /// <param name="paymentDayOfMonth"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    private static DateTime GetMonthlyDueDate(DateTime startDate, int period, int paymentDayOfMonth)
    {
        if (paymentDayOfMonth < 1 || paymentDayOfMonth > 31)
            throw new Exception("Ngày trả nợ trong tháng phải từ 1 đến 31.");

        var localStart = VietnamTime.FromUtc(startDate);
        var targetMonth = localStart.AddMonths(period);

        var day = Math.Min(paymentDayOfMonth, DateTime.DaysInMonth(targetMonth.Year, targetMonth.Month));

        return VietnamTime.ToUtc(new DateTime(
            targetMonth.Year,
            targetMonth.Month,
            day,
            localStart.Hour,
            localStart.Minute,
            localStart.Second,
            DateTimeKind.Unspecified
        ));
    }

    /// <summary>
    /// !Tính lãi ngày
    /// </summary>
    /// <param name="startDate"></param>
    /// <param name="endDate"></param>
    /// <returns></returns>
    private static int CalculateInterestDays(DateTime startDate, DateTime endDate)
    {
        var days = (endDate.Date - startDate.Date).Days;

        return Math.Max(days, 1);
    }

    /// <summary>
    /// !Tính lãi theo kỳ
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="openingPrincipal"></param>
    /// <param name="periodStart"></param>
    /// <param name="periodEnd"></param>
    /// <returns></returns>
    private static decimal CalculateInterestForPeriod(Loan loan, decimal openingPrincipal, DateTime periodStart, DateTime periodEnd)
    {
        if (loan.RepaymentMethod == RepaymentMethod.NoInterest ||
            loan.InterestRate == 0)
        {
            return 0;
        }

        if (loan.IsInterestAccruedDaily)
        {
            var days = CalculateInterestDays(periodStart, periodEnd);
            var dailyRate = GetDailyRate(loan);

            return RoundMoney(openingPrincipal * dailyRate * days);
        }

        var monthlyRate = GetMonthlyRate(loan);

        return RoundMoney(openingPrincipal * monthlyRate);
    }

    /// <summary>
    /// Tính lãi phẳng
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="originalPrincipal"></param>
    /// <param name="periodStart"></param>
    /// <param name="periodEnd"></param>
    /// <returns></returns>
    private static decimal CalculateFlatRateInterestForPeriod(Loan loan, decimal originalPrincipal, DateTime periodStart, DateTime periodEnd)
    {
        if (loan.InterestRate == 0)
            return 0;

        if (loan.IsInterestAccruedDaily)
        {
            var days = CalculateInterestDays(periodStart, periodEnd);
            var dailyRate = GetDailyRate(loan);

            return RoundMoney(originalPrincipal * dailyRate * days);
        }

        var monthlyRate = GetMonthlyRate(loan);

        return RoundMoney(originalPrincipal * monthlyRate);
    }

    /// <summary>
    /// !Tính lãi cho SinglePayment
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="principal"></param>
    /// <param name="periodStart"></param>
    /// <param name="periodEnd"></param>
    /// <param name="durationMonths"></param>
    /// <returns></returns>
    private static decimal CalculateSinglePaymentInterest(Loan loan, decimal principal, DateTime periodStart, DateTime periodEnd, int durationMonths)
    {
        if (loan.RepaymentMethod == RepaymentMethod.NoInterest || loan.InterestRate == 0)
        {
            return 0;
        }

        if (loan.IsInterestAccruedDaily || loan.DurationUnit == DurationUnit.Day)
        {
            var days = CalculateInterestDays(periodStart, periodEnd);
            var dailyRate = GetDailyRate(loan);

            return RoundMoney(principal * dailyRate * days);
        }

        var monthlyRate = GetMonthlyRate(loan);

        return RoundMoney(principal * monthlyRate * durationMonths);
    }

    /// <summary>
    /// !Lãi suất tháng
    /// </summary>
    /// <param name="loan"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    private static decimal GetMonthlyRate(Loan loan)
    {
        var rate = loan.InterestRate / 100m;

        return loan.InterestUnit switch
        {
            InterestUnit.PercentPerYear => rate / 12m,
            InterestUnit.PercentPerMonth => rate,
            InterestUnit.PercentPerDay => rate * 30m,
            _ => throw new Exception("Đơn vị lãi suất không hợp lệ.")
        };
    }

    /// <summary>
    /// !Lãi suất ngày
    /// </summary>
    /// <param name="loan"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    private static decimal GetDailyRate(Loan loan)
    {
        var rate = loan.InterestRate / 100m;

        return loan.InterestUnit switch
        {
            InterestUnit.PercentPerYear => rate / 365m,
            InterestUnit.PercentPerMonth => rate / 30m,
            InterestUnit.PercentPerDay => rate,
            _ => throw new Exception("Đơn vị lãi suất không hợp lệ.")
        };
    }

    /// <summary>
    /// !Làm tròn tiền
    /// </summary>
    /// <param name="value"></param>
    /// <returns></returns>
    public static decimal RoundMoney(decimal value)
    {
        return Math.Round(value, 2, MidpointRounding.AwayFromZero);
    }

    /// <summary>
    /// !Hàm mũ
    /// </summary>
    /// <param name="value"></param>
    /// <param name="exponent"></param>
    /// <returns></returns>
    private static decimal Pow(decimal value, int exponent)
    {
        return (decimal)Math.Pow((double)value, exponent);
    }
}
