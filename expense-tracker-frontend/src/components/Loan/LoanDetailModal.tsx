import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import { useMemo, useState } from "react";
import {
  X,
  CalendarDays,
  CircleDollarSign,
  Percent,
  Wallet,
  BadgeInfo,
  Clock3,
  ShieldCheck,
} from "lucide-react";

import { formatMoney } from "../../utils/formatMoney";
import { RepaymentModal } from "./RepaymentModal";

import {
  type LoanResponse,
  type RepaymentScheduleResponse,
} from "../../services/loanService";

import {
  DurationUnit,
  InterestUnit,
  LoanStatus,
  PrepaymentPolicy,
  RepaymentMethod,
  RepaymentScheduleStatus,
} from "../../types/enum";
import ModalPortal from "../Base/ModalPortal";
import { formatDay } from "../../utils/formatDate";

interface LoanDetailModalProps {
  loan: LoanResponse | null;
  onClose: () => void;
}

function formatDate(value?: string | null) {
  if (!value) return "--";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "--";

  return formatDay(date);
}

function getUnpaidAmount(schedule: RepaymentScheduleResponse) {
  return Number(schedule.unpaidAmount ?? 0);
}

function getPaidTotal(schedule: RepaymentScheduleResponse) {
  return Number(schedule.paidTotalAmount ?? 0);
}

function getInterestUnitLabel(value: number) {
  switch (value) {
    case InterestUnit.PercentPerYear:
      return getT().loan.year2;
    case InterestUnit.PercentPerMonth:
      return getT().loan.month2;
    case InterestUnit.PercentPerDay:
      return getT().loan.day2;
    default:
      return "%";
  }
}

function getDurationUnitLabel(value: number) {
  switch (value) {
    case DurationUnit.Day:
      return getT().common.days;
    case DurationUnit.Month:
      return getT().common.months;
    case DurationUnit.Year:
      return getT().common.years;
    default:
      return "";
  }
}

function getRepaymentMethodLabel(value: number) {
  switch (value) {
    case RepaymentMethod.NoInterest:
      return getT().common.interestFree;
    case RepaymentMethod.SinglePayment:
      return getT().common.repayOnceAtTheEnd;
    case RepaymentMethod.FlatRateInstallment:
      return getT().common.instalmentsFlatInterest;
    case RepaymentMethod.EqualPrincipal:
      return getT().loan.equalPrincipalDecreasingInterest;
    case RepaymentMethod.EqualPayment:
      return getT().loan.equalInstalments;
    case RepaymentMethod.InterestOnly:
      return getT().loan.regularInterestPrincipalAtTheEnd;
    default:
      return "--";
  }
}

function getPrepaymentPolicyLabel(value: number) {
  switch (value) {
    case PrepaymentPolicy.NotAllowed:
      return getT().loan.noPrepayment;
    case PrepaymentPolicy.AllowWithoutRecalculation:
      return getT().loan.prepaymentAllowedScheduleNotRecalculated;
    case PrepaymentPolicy.AllowAndRecalculateSchedule:
      return getT().loan.prepaymentAllowedScheduleRecalculated;
    default:
      return "--";
  }
}

function getLoanStatusLabel(value: number) {
  switch (value) {
    case LoanStatus.Active:
      return getT().common.active;
    case LoanStatus.Completed:
      return getT().loan.paidOff;
    case LoanStatus.Overdue:
      return getT().common.overdue;
    case LoanStatus.Cancelled:
      return getT().common.cancelled;
    default:
      return "--";
  }
}

function getLoanStatusClass(value: number) {
  switch (value) {
    case LoanStatus.Completed:
      return "text-muted";
    case LoanStatus.Overdue:
      return "text-primary";
    case LoanStatus.Cancelled:
      return "text-muted ";
    default:
      return "text-primary";
  }
}

export default function LoanDetailModal({
  loan,
  onClose,
}: LoanDetailModalProps) {
  const { t } = useTranslation();
  const [showSchedule, setShowSchedule] = useState(false);

  const schedules = useMemo(() => {
    return [...(loan?.schedules ?? [])].sort((a, b) => {
      const dueA = new Date(a.dueDate).getTime();
      const dueB = new Date(b.dueDate).getTime();

      if (dueA !== dueB) return dueA - dueB;

      return a.period - b.period;
    });
  }, [loan?.schedules]);

  const unpaidSchedules = useMemo(() => {
    return schedules.filter((schedule) => {
      return (
        getUnpaidAmount(schedule) > 0 ||
        schedule.status === RepaymentScheduleStatus.Pending ||
        schedule.status === RepaymentScheduleStatus.PartiallyPaid ||
        schedule.status === RepaymentScheduleStatus.Overdue
      );
    });
  }, [schedules]);

  if (!loan) return null;

  const principalAmount = Number(loan.principalAmount ?? 0);
  const remainingPrincipalAmount = Number(loan.remainingPrincipalAmount ?? 0);

  const paidPrincipalAmount = Math.max(
    0,
    principalAmount - remainingPrincipalAmount,
  );

  const percent =
    principalAmount > 0 ? (paidPrincipalAmount / principalAmount) * 100 : 0;

  const loanCurrency = loan.currency || "VND";

  const totalPaidAmount = schedules.reduce((sum, schedule) => {
    return sum + getPaidTotal(schedule);
  }, 0);

  const totalUnpaidAmount = schedules.reduce((sum, schedule) => {
    return sum + getUnpaidAmount(schedule);
  }, 0);

  const totalInterestAmount = schedules.reduce((sum, schedule) => {
    return sum + Number(schedule.interestAmount ?? 0);
  }, 0);

  const totalFeePenaltyAmount = schedules.reduce((sum, schedule) => {
    return (
      sum +
      Number(schedule.feeAmount ?? 0) +
      Number(schedule.penaltyAmount ?? 0)
    );
  }, 0);

  const canShowSchedule = schedules.length > 0;
  const nextPayment = unpaidSchedules[0] ?? null;

  return (
    <ModalPortal onClose={onClose}>
      <div className="fixed inset-0 z-[1000] bg-scrim flex items-center justify-center p-4">
        <div className="relative w-full max-w-xl max-h-[88vh] overflow-hidden bg-surface border border-line rounded-xl shadow-overlay flex flex-col">

          <div className="px-6 space-y-2 my-2">
            <h2 className="text-2xl font-semibold text-ink">
              {t.loan.loanDetails}
            </h2>

            <p className="text-sm font-medium text-muted">
              {loan.counterPartyName}
            </p>

            <p className="text-sm font-medium text-primary">
              {loan.isLending ? t.loan.moneyLent : t.loan.moneyBorrowed}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-20 p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink transition"
          >
            <X size={18} />
          </button>

          <div className="relative z-10 flex-1 overflow-y-auto px-4 py-2 custom-scrollbar">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div
                className="relative overflow-hidden rounded-lg bg-surface border border-line p-3.5"
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-primary-soft flex items-center justify-center">
                    <CircleDollarSign size={16} className="text-muted" />
                  </div>

                  <p className="text-sm font-medium text-muted">
                    {loan.isLending ? t.loan.collected : t.loan.paid}
                  </p>
                </div>

                <p className="text-lg font-semibold text-muted">
                  {formatMoney(totalPaidAmount, loanCurrency)}
                </p>

                <p className="mt-1 text-sm font-medium text-muted">
                  {t.loan.principal2} {loan.isLending ? t.loan.collected2 : t.loan.paid2}: {formatMoney(paidPrincipalAmount, loanCurrency)}
                </p>
              </div>

              <div
                className="relative overflow-hidden rounded-lg bg-surface border border-line p-3.5"
              >
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-primary-soft flex items-center justify-center">
                    <Wallet size={16} className="text-primary" />
                  </div>

                  <p className="text-sm font-medium text-muted">
                    {t.loan.remaining}
                  </p>
                </div>

                <p className="text-lg font-semibold text-primary">
                  {formatMoney(totalUnpaidAmount, loanCurrency)}
                </p>

                <p className="mt-1 text-sm font-medium text-muted">
                  {t.loan.principalLeft}{" "}
                  {formatMoney(remainingPrincipalAmount, loanCurrency)}
                </p>
              </div>
            </div>

            <div className="mb-4">
              <div className="flex justify-between text-sm font-medium text-muted mb-2">
                <span>{t.loan.share} {loan.isLending ? t.loan.collected2 : t.loan.paid2} {t.loan.ofPrincipal}</span>
                <span>{percent.toFixed(0)}%</span>
              </div>

              <div className="h-3 bg-subtle rounded-full overflow-hidden border border-line">
                <div
                  className="h-full bg-primary transition-all duration-700"
                  style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }}
                />
              </div>
            </div>

            {nextPayment && (
              <div
                className="p-4 bg-primary-soft text-ink rounded-lg mb-4 border border-line"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-muted font-semibold">
                      {t.loan.nextInstalment}
                    </p>

                    <p className="mt-1 text-sm font-semibold">
                      {t.loan.instalment} {nextPayment.period}
                    </p>

                    <p className="text-xs text-muted font-medium mt-1">
                      {t.loan.due2} {formatDate(nextPayment.dueDate)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-muted font-semibold">
                      {loan.isLending ? t.loan.toCollect : t.loan.toPay}
                    </p>

                    <p className="mt-1 text-lg font-semibold">
                      {formatMoney(getUnpaidAmount(nextPayment), loanCurrency)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div
              className="text-sm text-muted space-y-2.5 mb-4 bg-surface border border-line rounded-lg p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <CircleDollarSign size={14} className="text-muted" />
                  {t.loan.originalPrincipal}
                </span>

                <b className="text-ink">
                  {formatMoney(principalAmount, loanCurrency)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <Percent size={14} className="text-primary" />
                  {t.loan.interestRate2}
                </span>

                <b className="text-ink">
                  {loan.interestRate}
                  {getInterestUnitLabel(loan.interestUnit)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <Clock3 size={14} className="text-primary" />
                  {t.loan.term2}
                </span>

                <b className="text-ink">
                  {loan.duration} {getDurationUnitLabel(loan.durationUnit)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <CalendarDays size={14} className="text-muted" />
                  {t.loan.start}
                </span>

                <b className="text-ink">
                  {formatDate(loan.startDate)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <CalendarDays size={14} className="text-primary" />
                  {t.loan.dueDate2}
                </span>

                <b className="text-ink">
                  {formatDate(loan.dueDate)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <BadgeInfo size={14} className="text-muted" />
                  {t.common.repaymentMethod}
                </span>

                <b className="text-ink text-right">
                  {getRepaymentMethodLabel(loan.repaymentMethod)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <ShieldCheck size={14} className="text-primary" />
                  {t.loan.prepayment}
                </span>

                <b className="text-ink text-right">
                  {getPrepaymentPolicyLabel(loan.prepaymentPolicy)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{t.loan.totalExpectedInterest}</span>

                <b className="text-ink">
                  {formatMoney(totalInterestAmount, loanCurrency)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{t.loan.feesPenalties}</span>

                <b className="text-ink">
                  {formatMoney(totalFeePenaltyAmount, loanCurrency)}
                </b>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{t.common.status}</span>

                <b className={getLoanStatusClass(loan.status)}>
                  {getLoanStatusLabel(loan.status)}
                </b>
              </div>

              {loan.paymentDayOfMonth && (
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{t.loan.monthlyPaymentDay}</span>

                  <b className="text-ink">
                    {t.dashboard.day} {loan.paymentDayOfMonth}
                  </b>
                </div>
              )}

              {loan.note && (
                <div className="pt-2 border-t border-line">
                  <p className="font-medium mb-1">{t.common.note}</p>
                  <p className="text-ink font-normal leading-relaxed">
                    {loan.note}
                  </p>
                </div>
              )}
            </div>

            {!canShowSchedule && (
              <div className="mb-5 rounded-xl bg-subtle border border-line px-4 py-3 text-sm font-normal text-muted">
                {t.loan.thisLoanHasNoRepaymentSchedule}
              </div>
            )}
          </div>

          <div className="relative z-10 p-4 bg-surface border-t border-line">
            <button
              type="button"
              onClick={() => setShowSchedule(true)}
              disabled={!canShowSchedule}
              className="w-full py-4 rounded-lg bg-primary hover:bg-primary-strong text-on-primary font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {t.loan.viewRepaymentSchedule}
            </button>
          </div>
        </div>
      </div>

      <RepaymentModal
        isOpen={showSchedule && canShowSchedule}
        onClose={() => setShowSchedule(false)}
        schedules={schedules}
        currency={loanCurrency}
      />
    </ModalPortal>
  );
}
