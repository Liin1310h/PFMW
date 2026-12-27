import type {
  LoanResponse,
  RepaymentScheduleResponse,
} from "../../services/loanService";
import { formatDay } from "../../utils/formatDate";

export function toLocalDateInput(date?: string | null) {
  if (!date) return "";

  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";

  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);

  return local.toISOString().slice(0, 10);
}

export function toIsoFromLocalDate(date: string) {
  const localDate = new Date(`${date}T00:00:00`);

  if (Number.isNaN(localDate.getTime())) {
    return null;
  }

  return localDate.toISOString();
}

export function formatDate(date?: string | null) {
  if (!date) return "-";

  const d = new Date(date);

  if (Number.isNaN(d.getTime())) return "-";

  return formatDay(d);
}

export function hasAnyRepayment(loan: LoanResponse) {
  return loan.schedules.some((schedule) => {
    return (
      schedule.isPaid ||
      schedule.paidTotalAmount > 0 ||
      schedule.paidPrincipalAmount > 0 ||
      schedule.paidInterestAmount > 0 ||
      schedule.paidFeeAmount > 0 ||
      schedule.paidPenaltyAmount > 0
    );
  });
}

export const PREPAYMENT_POLICY = {
  NotAllowed: 0,
  AllowWithoutRecalculation: 1,
  AllowAndRecalculateSchedule: 2,
} as const;

export function getScheduleUnpaidAmount(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidAmount ?? 0);
}

export function getScheduleUnpaidPrincipal(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidPrincipalAmount ?? 0);
}

export function getScheduleUnpaidInterest(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidInterestAmount ?? 0);
}

export function getScheduleUnpaidFee(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidFeeAmount ?? 0);
}

export function getScheduleUnpaidPenalty(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidPenaltyAmount ?? 0);
}

export function resolvePrepaymentPolicy(value: unknown) {
  if (typeof value === "number") return value;

  if (typeof value === "string") {
    const numeric = Number(value);

    if (!Number.isNaN(numeric)) return numeric;

    if (value in PREPAYMENT_POLICY) {
      return PREPAYMENT_POLICY[value as keyof typeof PREPAYMENT_POLICY];
    }
  }

  return PREPAYMENT_POLICY.NotAllowed;
}

export function sumFirstSchedules(
  schedules: RepaymentScheduleResponse[],
  count: number,
) {
  return schedules
    .slice(0, count)
    .reduce((sum, schedule) => sum + getScheduleUnpaidAmount(schedule), 0);
}

export function buildRepaymentPreview(
  amount: number,
  schedules: RepaymentScheduleResponse[],
) {
  let remainingAmount = amount;

  return schedules
    .map((schedule) => {
      if (remainingAmount <= 0) return null;

      const unpaidAmount = getScheduleUnpaidAmount(schedule);
      const appliedAmount = Math.min(remainingAmount, unpaidAmount);

      remainingAmount -= appliedAmount;

      return {
        scheduleId: schedule.id,
        period: schedule.period,
        dueDate: schedule.dueDate,
        unpaidAmount,
        appliedAmount,
        remainingAfterPayment: Math.max(0, unpaidAmount - appliedAmount),
        isFullyPaid: appliedAmount >= unpaidAmount,
      };
    })
    .filter(Boolean) as Array<{
    scheduleId: number;
    period: number;
    dueDate: string;
    unpaidAmount: number;
    appliedAmount: number;
    remainingAfterPayment: number;
    isFullyPaid: boolean;
  }>;
}
