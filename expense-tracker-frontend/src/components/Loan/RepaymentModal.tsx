import { getT } from "../../utils/i18n";
import { X } from "lucide-react";
import { useTranslation } from "../../hook/useTranslation";
import {
  RepaymentScheduleStatus,
  type RepaymentScheduleStatus as RepaymentScheduleStatusValue,
} from "../../types/enum";
import ModalPortal from "../Base/ModalPortal";
import { formatMoney } from "../../utils/formatMoney";
import { formatDay } from "../../utils/formatDate";

export interface RepaymentScheduleRow {
  id?: number;
  period: number;

  periodStartDate?: string | null;
  periodEndDate?: string | null;
  dueDate?: string | null;
  interestDays?: number;

  openingPrincipalBalance?: number;

  principalAmount: number;
  interestAmount: number;
  feeAmount?: number;
  penaltyAmount?: number;

  totalAmount: number;

  closingPrincipalBalance?: number;

  paidPrincipalAmount?: number;
  paidInterestAmount?: number;
  paidFeeAmount?: number;
  paidPenaltyAmount?: number;
  paidTotalAmount?: number;

  unpaidPrincipalAmount?: number;
  unpaidInterestAmount?: number;
  unpaidFeeAmount?: number;
  unpaidPenaltyAmount?: number;
  unpaidAmount?: number;

  status?: RepaymentScheduleStatusValue;
  isPaid?: boolean;
  paidDate?: string | null;
}

interface RepaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  schedules?: RepaymentScheduleRow[];
  currency: string;
}

const formatDate = (value?: string | null) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return formatDay(date);
};

const getUnpaidAmount = (row: RepaymentScheduleRow) => {
  if (row.unpaidAmount !== undefined && row.unpaidAmount !== null) {
    return Number(row.unpaidAmount || 0);
  }

  return Math.max(
    0,
    Number(row.totalAmount || 0) - Number(row.paidTotalAmount || 0),
  );
};

const getPaidAmount = (row: RepaymentScheduleRow) => {
  return Number(row.paidTotalAmount || 0);
};

const getScheduleStatusText = (row: RepaymentScheduleRow) => {
  if (row.status === RepaymentScheduleStatus.Paid || row.isPaid) {
    return getT().loan.paid3;
  }

  if (row.status === RepaymentScheduleStatus.PartiallyPaid) {
    return getT().loan.partlyPaid;
  }

  if (row.status === RepaymentScheduleStatus.Overdue) {
    return getT().common.overdue;
  }

  if (row.status === RepaymentScheduleStatus.Cancelled) {
    return getT().loan.cancelled;
  }

  if (getPaidAmount(row) > 0) {
    return getT().loan.partlyPaid;
  }

  return getT().loan.unpaid;
};

const getScheduleStatusClass = (row: RepaymentScheduleRow) => {
  if (row.status === RepaymentScheduleStatus.Paid || row.isPaid) {
    return "bg-primary-soft text-muted  ";
  }

  if (row.status === RepaymentScheduleStatus.Overdue) {
    return "bg-danger-soft text-danger";
  }

  if (
    row.status === RepaymentScheduleStatus.PartiallyPaid ||
    getPaidAmount(row) > 0
  ) {
    return "bg-subtle text-muted  ";
  }

  if (row.status === RepaymentScheduleStatus.Cancelled) {
    return "bg-subtle text-muted  ";
  }

  return "bg-subtle text-muted  ";
};

export const RepaymentModal = ({
  isOpen,
  onClose,
  schedules = [],
  currency,
}: RepaymentModalProps) => {
  const { t } = useTranslation();

  const totalPrincipal = schedules.reduce(
    (sum, row) => sum + Number(row.principalAmount || 0),
    0,
  );

  const totalInterest = schedules.reduce(
    (sum, row) => sum + Number(row.interestAmount || 0),
    0,
  );

  const totalFeePenalty = schedules.reduce(
    (sum, row) =>
      sum + Number(row.feeAmount || 0) + Number(row.penaltyAmount || 0),
    0,
  );

  const totalPayable = schedules.reduce(
    (sum, row) => sum + Number(row.totalAmount || 0),
    0,
  );

  const totalPaid = schedules.reduce((sum, row) => sum + getPaidAmount(row), 0);

  const totalUnpaid = schedules.reduce(
    (sum, row) => sum + getUnpaidAmount(row),
    0,
  );

  if (!isOpen) return null;

  return (
    <ModalPortal onClose={onClose}>
      <div className="absolute inset-0 z-[1000]">
        <div
          className="absolute inset-0 bg-scrim h-full w-full"
          onClick={onClose}
        />

        <div className="absolute inset-0 flex items-end md:items-center justify-center p-4">
          <div
            className="relative w-full max-w-5xl p-2 bg-surface shadow-overlay border border-line rounded-t-xl md:rounded-xl max-h-[90vh] flex flex-col md: overflow-hidden"
          >

            <div className="relative z-10 px-6 py-3 flex justify-between items-center border-b border-line">
              <div>
                <h2 className="text-lg md:text-xl font-semibold text-ink">
                  {t.loan.scheduleTitle}
                </h2>

                <p className="text-sm font-medium text-muted mt-1">
                  {t.loan.total} {schedules.length} {t.loan.instalments}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative z-10 flex-1 overflow-y-auto px-2 py-4 custom-scrollbar">
              {schedules.length === 0 ? (
                <div className="p-8 text-center text-sm font-medium text-muted">
                  {t.loan.noRepaymentScheduleToShow}
                </div>
              ) : (
                <div className="min-w-[900px] space-y-3">
                  <div className="grid grid-cols-[54px_96px_1fr_1fr_1fr_1fr_1fr_130px] gap-2 px-4 text-sm font-medium text-muted">
                    <span>{t.loan.period}</span>
                    <span className="text-right">{t.loan.dueDate3}</span>
                    <span className="text-right">{t.loan.openingPrincipal}</span>
                    <span className="text-right">{t.loan.principal}</span>
                    <span className="text-right">{t.loan.interest}</span>
                    <span className="text-right">{t.loan.instalmentTotal}</span>
                    <span className="text-right">{t.loan.leftToPay}</span>
                    <span className="text-right">{t.common.status}</span>
                  </div>

                  {schedules.map((row) => {
                    const statusText = getScheduleStatusText(row);
                    const statusClass = getScheduleStatusClass(row);

                    const openingPrincipal =
                      row.openingPrincipalBalance ?? row.principalAmount;

                    const unpaidAmount = getUnpaidAmount(row);

                    return (
                      <div
                        key={row.id || row.period}
                        className="grid grid-cols-[54px_96px_1fr_1fr_1fr_1fr_1fr_130px] gap-2 items-center p-3 md:p-4 bg-surface text-ink rounded-xl border border-line hover:bg-subtle transition-all"
                      >
                        <span
                          className="w-7 h-7 flex items-center justify-center bg-primary text-on-primary rounded-full text-xs font-semibold"
                        >
                          {row.period}
                        </span>

                        <span className="text-right text-xs md:text-sm font-medium">
                          {formatDate(row.dueDate)}
                        </span>

                        <span className="text-right text-xs md:text-sm font-medium">
                          {formatMoney(openingPrincipal, currency)}
                        </span>

                        <span className="text-right text-xs md:text-sm font-medium">
                          {formatMoney(row.principalAmount, currency)}
                        </span>

                        <span className="text-right text-xs md:text-sm font-semibold text-primary">
                          {formatMoney(row.interestAmount, currency)}
                        </span>

                        <span className="text-right text-xs md:text-sm font-semibold">
                          {formatMoney(row.totalAmount, currency)}
                        </span>

                        <span className="text-right text-xs md:text-sm font-semibold text-primary">
                          {formatMoney(unpaidAmount, currency)}
                        </span>

                        <span
                          className={`justify-self-end whitespace-nowrap px-2 py-1 rounded-full text-xs font-semibold ${statusClass}`}
                        >
                          {statusText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="relative z-10 p-3 bg-subtle border-t border-line grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="flex flex-col gap-1 p-4 bg-surface border border-line rounded-xl">
                <p className="text-sm font-medium text-muted">
                  {t.loan.totalPrincipal}
                </p>

                <p className="text-base font-semibold text-ink">
                  {formatMoney(totalPrincipal, currency)}
                </p>
              </div>

              <div className="flex flex-col gap-1 p-4 bg-surface border border-line rounded-xl">
                <p className="text-sm font-medium text-muted">
                  {t.loan.totalInterest2}
                </p>

                <p className="text-base font-semibold text-primary">
                  {formatMoney(totalInterest, currency)}
                </p>
              </div>

              <div className="flex flex-col gap-1 p-4 bg-surface border border-line rounded-xl">
                <p className="text-sm font-medium text-muted">
                  {t.loan.feesPenalties2}
                </p>

                <p className="text-base font-semibold text-primary">
                  {formatMoney(totalFeePenalty, currency)}
                </p>
              </div>

              <div className="flex flex-col gap-1 p-4 bg-surface border border-line rounded-xl">
                <p className="text-sm font-medium text-muted">
                  {t.loan.paid3}
                </p>

                <p className="text-base font-semibold text-muted">
                  {formatMoney(totalPaid, currency)}
                </p>
              </div>

              <div className="flex flex-col gap-1 p-4 bg-primary-soft border border-line rounded-xl">
                <p className="text-sm font-medium text-muted">
                  {t.loan.leftToPay}
                </p>

                <p className="text-base font-semibold text-ink">
                  {formatMoney(totalUnpaid || totalPayable - totalPaid, currency)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
