using ExpenseTrackerAPI.Application.Common;
using ExpenseTrackerAPI.Domain.Entities;
using ExpenseTrackerAPI.Domain.Enums;
using static ExpenseTrackerAPI.Application.Services.LoanScheduleCalculator;

namespace ExpenseTrackerAPI.Application.Services;

public sealed class PaymentAllocationResult
{
    public decimal PrincipalPaid { get; set; }
    public decimal InterestPaid { get; set; }
    public decimal FeePaid { get; set; }
    public decimal PenaltyPaid { get; set; }

    public decimal TotalPaid { get; set; }

    public decimal UnappliedAmount { get; set; }
}

/// <summary>
/// Phân bổ tiền thanh toán vào các kỳ trả nợ. Không truy cập cơ sở dữ liệu.
/// </summary>
public static class LoanPaymentAllocator
{
    /// <summary>
    /// !Phân bổ tiền vào các kỳ
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="period"></param>
    /// <param name="totalPaid"></param>
    /// <param name="paidDate"></param>
    /// <returns></returns>
    public static PaymentAllocationResult ApplyPaymentToSchedules(Loan loan, int? period, decimal totalPaid, DateTime paidDate)
    {
        var result = new PaymentAllocationResult();

        var schedules = BuildRepaymentTargets(loan, period);

        if (!schedules.Any())
        {
            result.UnappliedAmount = totalPaid;
            return result;
        }

        var remainingPayment = totalPaid;

        foreach (var schedule in schedules)
        {
            if (remainingPayment <= 0)
                break;

            var applied = ApplyPaymentToSingleSchedule(
                loan.AllocationStrategy,
                schedule,
                remainingPayment
            );

            remainingPayment = RoundMoney(remainingPayment - applied.TotalPaid);

            result.FeePaid += applied.FeePaid;
            result.PenaltyPaid += applied.PenaltyPaid;
            result.InterestPaid += applied.InterestPaid;
            result.PrincipalPaid += applied.PrincipalPaid;
            result.TotalPaid += applied.TotalPaid;

            UpdateSchedulePaymentStatus(schedule, paidDate);
        }

        result.FeePaid = RoundMoney(result.FeePaid);
        result.PenaltyPaid = RoundMoney(result.PenaltyPaid);
        result.InterestPaid = RoundMoney(result.InterestPaid);
        result.PrincipalPaid = RoundMoney(result.PrincipalPaid);
        result.TotalPaid = RoundMoney(result.TotalPaid);
        result.UnappliedAmount = RoundMoney(remainingPayment);

        return result;
    }

    /// <summary>
    /// !Chọn các kỳ được thanh toán
    /// </summary>
    /// <param name="loan"></param>
    /// <param name="period"></param>
    /// <returns></returns>
    /// <exception cref="Exception"></exception>
    private static List<RepaymentSchedule> BuildRepaymentTargets(Loan loan, int? period)
    {
        var unpaidSchedules = loan.Schedules
            .Where(s => s.Status != RepaymentScheduleStatus.Cancelled)
            .Where(s => s.UnpaidAmount > 0)
            .OrderBy(s => s.Period)
            .ToList();

        if (!unpaidSchedules.Any())
            return new List<RepaymentSchedule>();

        var firstUnpaidSchedule = unpaidSchedules.First();

        if (period.HasValue)
        {
            var selectedSchedule = unpaidSchedules
                .FirstOrDefault(s => s.Period == period.Value);

            if (selectedSchedule == null)
                throw new Exception("Kỳ thanh toán không tồn tại hoặc đã được thanh toán đủ.");

            // Chặn không cho trả kỳ sau mà kỳ trước chưa trả
            if (selectedSchedule.Period != firstUnpaidSchedule.Period)
            {
                throw new Exception(
                    $"Vui lòng thanh toán kỳ {firstUnpaidSchedule.Period} trước khi thanh toán kỳ {selectedSchedule.Period}."
                );
            }

            if (loan.PrepaymentPolicy == PrepaymentPolicy.AllowAndRecalculateSchedule)
            {
                throw new Exception("Chức năng trả trước và tính lại lịch trả nợ chưa được hỗ trợ.");
            }

            if (loan.PrepaymentPolicy == PrepaymentPolicy.AllowWithoutRecalculation)
            {
                return unpaidSchedules
                    .Where(s => s.Period >= selectedSchedule.Period)
                    .OrderBy(s => s.Period)
                    .ToList();
            }

            return new List<RepaymentSchedule> { selectedSchedule };
        }

        if (loan.PrepaymentPolicy == PrepaymentPolicy.NotAllowed)
        {
            return new List<RepaymentSchedule> { firstUnpaidSchedule };
        }

        return unpaidSchedules;
    }

    /// <summary>
    /// !Cập nhật trạng thái từng kỳ
    /// </summary>
    /// <param name="schedule"></param>
    /// <param name="paidDate"></param>
    private static void UpdateSchedulePaymentStatus(RepaymentSchedule schedule, DateTime paidDate)
    {
        schedule.PaidTotalAmount = RoundMoney(
            schedule.PaidPrincipalAmount +
            schedule.PaidInterestAmount +
            schedule.PaidFeeAmount +
            schedule.PaidPenaltyAmount
        );

        if (schedule.UnpaidAmount <= 0)
        {
            schedule.IsPaid = true;
            schedule.PaidDate = paidDate;
            schedule.Status = RepaymentScheduleStatus.Paid;
            return;
        }

        if (schedule.PaidTotalAmount > 0)
        {
            schedule.IsPaid = false;
            schedule.PaidDate = null;

            schedule.Status = VietnamTime.ToDate(paidDate) > VietnamTime.ToDate(schedule.DueDate)
                ? RepaymentScheduleStatus.Overdue
                : RepaymentScheduleStatus.PartiallyPaid;

            return;
        }

        schedule.IsPaid = false;
        schedule.PaidDate = null;

        schedule.Status = VietnamTime.ToDate(paidDate) > VietnamTime.ToDate(schedule.DueDate)
            ? RepaymentScheduleStatus.Overdue
            : RepaymentScheduleStatus.Pending;
    }

    /// <summary>
    /// !Phân bổ tiền vào một kỳ
    /// </summary>
    /// <param name="strategy"></param>
    /// <param name="schedule"></param>
    /// <param name="availableAmount"></param>
    /// <returns></returns>
    private static PaymentAllocationResult ApplyPaymentToSingleSchedule(PaymentAllocationStrategy strategy, RepaymentSchedule schedule, decimal availableAmount)
    {
        var result = new PaymentAllocationResult();

        if (availableAmount <= 0)
            return result;

        switch (strategy)
        {
            case PaymentAllocationStrategy.FeePenaltyInterestPrincipal:
                ApplyFee(schedule, result, ref availableAmount);
                ApplyPenalty(schedule, result, ref availableAmount);
                ApplyInterest(schedule, result, ref availableAmount);
                ApplyPrincipal(schedule, result, ref availableAmount);
                break;

            case PaymentAllocationStrategy.PrincipalInterest:
                ApplyPrincipal(schedule, result, ref availableAmount);
                ApplyInterest(schedule, result, ref availableAmount);
                ApplyFee(schedule, result, ref availableAmount);
                ApplyPenalty(schedule, result, ref availableAmount);
                break;

            case PaymentAllocationStrategy.InterestPrincipal:
            default:
                ApplyInterest(schedule, result, ref availableAmount);
                ApplyPrincipal(schedule, result, ref availableAmount);
                ApplyFee(schedule, result, ref availableAmount);
                ApplyPenalty(schedule, result, ref availableAmount);
                break;
        }

        result.TotalPaid = RoundMoney(
            result.FeePaid +
            result.PenaltyPaid +
            result.InterestPaid +
            result.PrincipalPaid
        );

        return result;
    }

    /// <summary>
    /// !Hàm apply phí
    /// </summary>
    /// <param name="schedule"></param>
    /// <param name="result"></param>
    /// <param name="availableAmount"></param>
    private static void ApplyFee(RepaymentSchedule schedule, PaymentAllocationResult result, ref decimal availableAmount)
    {
        var unpaid = schedule.UnpaidFeeAmount;

        if (unpaid <= 0 || availableAmount <= 0)
            return;

        var applied = Math.Min(availableAmount, unpaid);

        schedule.PaidFeeAmount = RoundMoney(schedule.PaidFeeAmount + applied);
        result.FeePaid = RoundMoney(result.FeePaid + applied);
        availableAmount = RoundMoney(availableAmount - applied);
    }

    /// <summary>
    /// !Apply tiền phạt
    /// </summary>
    /// <param name="schedule"></param>
    /// <param name="result"></param>
    /// <param name="availableAmount"></param>
    private static void ApplyPenalty(RepaymentSchedule schedule, PaymentAllocationResult result, ref decimal availableAmount)
    {
        var unpaid = schedule.UnpaidPenaltyAmount;

        if (unpaid <= 0 || availableAmount <= 0)
            return;

        var applied = Math.Min(availableAmount, unpaid);

        schedule.PaidPenaltyAmount = RoundMoney(schedule.PaidPenaltyAmount + applied);
        result.PenaltyPaid = RoundMoney(result.PenaltyPaid + applied);
        availableAmount = RoundMoney(availableAmount - applied);
    }

    /// <summary>
    /// !Apply lãi
    /// </summary>
    /// <param name="schedule"></param>
    /// <param name="result"></param>
    /// <param name="availableAmount"></param>
    private static void ApplyInterest(RepaymentSchedule schedule, PaymentAllocationResult result, ref decimal availableAmount)
    {
        var unpaid = schedule.UnpaidInterestAmount;

        if (unpaid <= 0 || availableAmount <= 0)
            return;

        var applied = Math.Min(availableAmount, unpaid);

        schedule.PaidInterestAmount = RoundMoney(schedule.PaidInterestAmount + applied);
        result.InterestPaid = RoundMoney(result.InterestPaid + applied);
        availableAmount = RoundMoney(availableAmount - applied);
    }

    /// <summary>
    /// !Apply tiền gốc
    /// </summary>
    /// <param name="schedule"></param>
    /// <param name="result"></param>
    /// <param name="availableAmount"></param>
    private static void ApplyPrincipal(RepaymentSchedule schedule, PaymentAllocationResult result, ref decimal availableAmount)
    {
        var unpaid = schedule.UnpaidPrincipalAmount;

        if (unpaid <= 0 || availableAmount <= 0)
            return;

        var applied = Math.Min(availableAmount, unpaid);

        schedule.PaidPrincipalAmount = RoundMoney(schedule.PaidPrincipalAmount + applied);
        result.PrincipalPaid = RoundMoney(result.PrincipalPaid + applied);
        availableAmount = RoundMoney(availableAmount - applied);
    }
}
