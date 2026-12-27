import { useState } from "react";
import {
  X,
  User,
  Percent,
  CalendarDays,
  MessageSquare,
  BellRing,
  Timer,
  Building2,
  Calculator,
  ShieldCheck,
  BadgePercent,
} from "lucide-react";
import toast from "react-hot-toast";

import { useTranslation } from "../../hook/useTranslation";
import ModalPortal from "../Base/ModalPortal";
import {
  updateLoan,
  type LoanResponse,
  type UpdateLoanPayload,
} from "../../services/loanService";

import {
  InterestUnit,
  DurationUnit,
  ReminderFrequency,
  LoanCounterPartyType,
  RepaymentMethod,
  PrepaymentPolicy,
  PaymentAllocationStrategy,
  type InterestUnit as InterestUnitValue,
  type DurationUnit as DurationUnitValue,
  type ReminderFrequency as ReminderFrequencyValue,
  type LoanCounterPartyType as LoanCounterPartyTypeValue,
  type RepaymentMethod as RepaymentMethodValue,
  type PrepaymentPolicy as PrepaymentPolicyValue,
  type PaymentAllocationStrategy as PaymentAllocationStrategyValue,
} from "../../types/enum";
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  formatDate,
  hasAnyRepayment,
  toIsoFromLocalDate,
  toLocalDateInput,
} from "./loanModalHelpers";

interface Props {
  loan: LoanResponse;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

export default function EditLoanModal({ loan, onClose, onSuccess }: Props) {
  const { t } = useTranslation();

  const lockedScheduleFields = hasAnyRepayment(loan);

  const [counterPartyName, setCounterPartyName] = useState(
    loan.counterPartyName || "",
  );

  const [counterPartyType, setCounterPartyType] =
    useState<LoanCounterPartyTypeValue>(
      loan.counterPartyType ?? LoanCounterPartyType.Personal,
    );

  const [interestRate, setInterestRate] = useState(
    loan.interestRate !== undefined && loan.interestRate !== null
      ? String(loan.interestRate)
      : "0",
  );

  const [interestUnit, setInterestUnit] = useState<InterestUnitValue>(
    loan.interestUnit ?? InterestUnit.PercentPerMonth,
  );

  const [duration, setDuration] = useState(
    loan.duration !== undefined && loan.duration !== null
      ? String(loan.duration)
      : "",
  );

  const [durationUnit, setDurationUnit] = useState<DurationUnitValue>(
    loan.durationUnit ?? DurationUnit.Month,
  );

  const [startDate, setStartDate] = useState(toLocalDateInput(loan.startDate));

  const [repaymentMethod, setRepaymentMethod] = useState<RepaymentMethodValue>(
    loan.repaymentMethod ?? RepaymentMethod.NoInterest,
  );

  const [prepaymentPolicy, setPrepaymentPolicy] =
    useState<PrepaymentPolicyValue>(
      loan.prepaymentPolicy ?? PrepaymentPolicy.NotAllowed,
    );

  const [allocationStrategy, setAllocationStrategy] =
    useState<PaymentAllocationStrategyValue | null>(
      loan.allocationStrategy ?? null,
    );

  const [lateFeeRate, setLateFeeRate] = useState(
    loan.lateFeeRate !== undefined && loan.lateFeeRate !== null
      ? String(loan.lateFeeRate)
      : "",
  );

  const [prepaymentFeeRate, setPrepaymentFeeRate] = useState(
    loan.prepaymentFeeRate !== undefined && loan.prepaymentFeeRate !== null
      ? String(loan.prepaymentFeeRate)
      : "",
  );

  const [paymentDayOfMonth, setPaymentDayOfMonth] = useState(
    loan.paymentDayOfMonth !== undefined && loan.paymentDayOfMonth !== null
      ? String(loan.paymentDayOfMonth)
      : "",
  );

  const [isInterestAccruedDaily, setIsInterestAccruedDaily] = useState(
    loan.isInterestAccruedDaily ?? false,
  );

  const [note, setNote] = useState(loan.note || "");

  const [isRecurringReminder, setIsRecurringReminder] = useState(
    loan.isRecurringReminder || false,
  );

  const [reminderBeforeDays, setReminderBeforeDays] = useState(
    loan.reminderBeforeDays !== undefined && loan.reminderBeforeDays !== null
      ? String(loan.reminderBeforeDays)
      : "0",
  );

  const [reminderFrequency, setReminderFrequency] =
    useState<ReminderFrequencyValue>(
      loan.reminderFrequency ?? ReminderFrequency.Monthly,
    );

  const [loading, setLoading] = useState(false);

  const inputClass =
    "w-full bg-surface text-ink border border-line py-3 px-4 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted transition-all disabled:opacity-60 disabled:cursor-not-allowed";

  const labelClass =
    "text-sm font-medium text-muted flex items-center gap-2 ml-1 ";

  const handleRepaymentMethodChange = (value: RepaymentMethodValue) => {
    setRepaymentMethod(value);

    if (value === RepaymentMethod.NoInterest) {
      setInterestRate("0");
    }
  };

  const handleSubmit = async () => {
    if (!counterPartyName.trim()) {
      toast.error(t.loan.errorCounterparty);
      return;
    }

    const parsedInterestRate =
      repaymentMethod === RepaymentMethod.NoInterest
        ? 0
        : interestRate.trim() === ""
          ? 0
          : Number(interestRate);

    if (Number.isNaN(parsedInterestRate) || parsedInterestRate < 0) {
      toast.error(t.loan.errorInvalidInterestRate);
      return;
    }

    const parsedDuration = Number(duration);

    if (!lockedScheduleFields) {
      if (!duration || Number.isNaN(parsedDuration) || parsedDuration <= 0) {
        toast.error(t.loan.theTermIsNotValid);
        return;
      }

      if (!startDate) {
        toast.error(t.common.theStartDateIsNotValid);
        return;
      }

      if (!toIsoFromLocalDate(startDate)) {
        toast.error(t.common.theStartDateIsNotValid);
        return;
      }

      if (
        durationUnit === DurationUnit.Day &&
        repaymentMethod !== RepaymentMethod.NoInterest &&
        repaymentMethod !== RepaymentMethod.SinglePayment
      ) {
        toast.error(
          t.loan.termsInDaysAreOnlyAvailable,
        );
        return;
      }

      if (
        paymentDayOfMonth !== "" &&
        (Number(paymentDayOfMonth) < 1 || Number(paymentDayOfMonth) > 31)
      ) {
        toast.error(t.loan.theMonthlyPaymentDayMustBe);
        return;
      }
    }

    const parsedReminderBeforeDays =
      reminderBeforeDays.trim() === "" ? 0 : Number(reminderBeforeDays);

    if (
      isRecurringReminder &&
      (Number.isNaN(parsedReminderBeforeDays) || parsedReminderBeforeDays < 0)
    ) {
      toast.error(t.loan.theNumberOfDaysToRemind);
      return;
    }

    const parsedLateFeeRate =
      lateFeeRate.trim() === "" ? null : Number(lateFeeRate);

    if (
      parsedLateFeeRate !== null &&
      (Number.isNaN(parsedLateFeeRate) || parsedLateFeeRate < 0)
    ) {
      toast.error(t.loan.theLateFeeIsNotValid);
      return;
    }

    const parsedPrepaymentFeeRate =
      prepaymentFeeRate.trim() === "" ? null : Number(prepaymentFeeRate);

    if (
      parsedPrepaymentFeeRate !== null &&
      (Number.isNaN(parsedPrepaymentFeeRate) || parsedPrepaymentFeeRate < 0)
    ) {
      toast.error(t.loan.thePrepaymentFeeIsNotValid);
      return;
    }

    const payload: UpdateLoanPayload = {
      counterPartyType,
      counterPartyName: counterPartyName.trim(),

      allocationStrategy,
      lateFeeRate: parsedLateFeeRate,
      prepaymentFeeRate: parsedPrepaymentFeeRate,

      note: note.trim(),

      isRecurringReminder,
      reminderBeforeDays: parsedReminderBeforeDays,
      reminderFrequency,
    };

    if (!lockedScheduleFields) {
      payload.interestRate = parsedInterestRate;
      payload.interestUnit = interestUnit;

      payload.duration = parsedDuration;
      payload.durationUnit = durationUnit;

      payload.startDate = toIsoFromLocalDate(startDate);

      payload.repaymentMethod = repaymentMethod;
      payload.prepaymentPolicy = prepaymentPolicy;

      payload.paymentDayOfMonth =
        paymentDayOfMonth.trim() === "" ? null : Number(paymentDayOfMonth);

      payload.isInterestAccruedDaily = isInterestAccruedDaily;
    }

    setLoading(true);

    try {
      await updateLoan(loan.id, payload);

      toast.success(t.loan.updatedSuccessfully);

      await onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error(error);
      toast.error(getErrorMessage(error, t.common.error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPortal onClose={onClose}>
      <div className="absolute inset-0 z-[1000] flex items-center justify-center p-4">
        <div
          className="absolute inset-0 bg-scrim duration-300 h-full w-full"
          onClick={onClose}
        />

        <div
          className="relative w-full max-w-2xl max-h-[90vh] rounded-xl bg-surface border border-line shadow-overlay overflow-hidden flex flex-col duration-200"
        >

          <div className="relative z-10 px-6 py-5 text-ink border-b border-line shrink-0">
            <h2 className="mt-1 text-lg font-semibold">
              {t.loan.editLoan}
            </h2>

            <p className="mt-1 text-sm font-medium text-muted">
              {t.loan.currentDueDate} {formatDate(loan.dueDate)}
            </p>

            {lockedScheduleFields && (
              <p className="mt-2 text-sm font-medium text-primary">
                {t.loan.thisLoanAlreadyHasPaymentsFields}
              </p>
            )}

            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="absolute top-4 right-4 h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center disabled:opacity-50"
            >
              <X size={18} />
            </button>
          </div>

          <div className="relative z-10 p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className={labelClass}>
                  <User size={12} className="text-primary" />
                  {t.loan.counterParty}
                </label>

                <input
                  type="text"
                  value={counterPartyName}
                  onChange={(e) => setCounterPartyName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>
                  <Building2 size={12} className="text-primary" />
                  {t.loan.typeOfParty}
                </label>

                <select
                  value={counterPartyType}
                  onChange={(e) =>
                    setCounterPartyType(
                      Number(e.target.value) as LoanCounterPartyTypeValue,
                    )
                  }
                  className={inputClass}
                >
                  <option value={LoanCounterPartyType.Personal}>{t.common.person}</option>
                  <option value={LoanCounterPartyType.Bank}>{t.common.bank}</option>
                  <option value={LoanCounterPartyType.Merchant}>
                    {t.loan.shop}
                  </option>
                  <option value={LoanCounterPartyType.Other}>{t.common.other}</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className={labelClass}>
                <Calculator size={12} className="text-primary" />
                {t.common.repaymentMethod}
              </label>

              <select
                value={repaymentMethod}
                onChange={(e) =>
                  handleRepaymentMethodChange(
                    Number(e.target.value) as RepaymentMethodValue,
                  )
                }
                disabled={lockedScheduleFields}
                className={inputClass}
              >
                <option value={RepaymentMethod.NoInterest}>{t.common.interestFree}</option>
                <option value={RepaymentMethod.SinglePayment}>
                  {t.common.repayOnceAtTheEnd}
                </option>
                <option value={RepaymentMethod.FlatRateInstallment}>
                  {t.common.instalmentsFlatInterest}
                </option>
                <option value={RepaymentMethod.EqualPrincipal}>
                  {t.loan.equalPrincipalDecreasingInterest}
                </option>
                <option value={RepaymentMethod.EqualPayment}>
                  {t.loan.equalInstalments}
                </option>
                <option value={RepaymentMethod.InterestOnly}>
                  {t.loan.regularInterestPrincipalAtTheEnd}
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className={labelClass}>
                  <Percent size={12} className="text-primary" />
                  {t.loan.interestRate}
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  disabled={
                    lockedScheduleFields ||
                    repaymentMethod === RepaymentMethod.NoInterest
                  }
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>
                  <Percent size={12} className="text-primary" />
                  {t.loan.interestUnit}
                </label>

                <select
                  value={interestUnit}
                  onChange={(e) =>
                    setInterestUnit(Number(e.target.value) as InterestUnitValue)
                  }
                  disabled={
                    lockedScheduleFields ||
                    repaymentMethod === RepaymentMethod.NoInterest
                  }
                  className={inputClass}
                >
                  <option value={InterestUnit.PercentPerYear}>{t.loan.year2}</option>
                  <option value={InterestUnit.PercentPerMonth}>
                    {t.loan.month2}
                  </option>
                  <option value={InterestUnit.PercentPerDay}>{t.loan.day2}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className={labelClass}>
                  <CalendarDays size={12} className="text-primary" />
                  {t.common.startDate}
                </label>

                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  disabled={lockedScheduleFields}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>
                  <Timer size={12} className="text-primary" />
                  {t.loan.term}
                </label>

                <input
                  type="number"
                  min="1"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  disabled={lockedScheduleFields}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>
                  <Timer size={12} className="text-primary" />
                  {t.loan.termUnit}
                </label>

                <select
                  value={durationUnit}
                  onChange={(e) =>
                    setDurationUnit(Number(e.target.value) as DurationUnitValue)
                  }
                  disabled={lockedScheduleFields}
                  className={inputClass}
                >
                  <option value={DurationUnit.Day}>{t.dashboard.day}</option>
                  <option value={DurationUnit.Month}>{t.common.month}</option>
                  <option value={DurationUnit.Year}>{t.common.year}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className={labelClass}>
                  <CalendarDays size={12} className="text-primary" />
                  {t.loan.paymentDayOfTheMonth}
                </label>

                <input
                  type="number"
                  min="1"
                  max="31"
                  value={paymentDayOfMonth}
                  onChange={(e) => setPaymentDayOfMonth(e.target.value)}
                  disabled={lockedScheduleFields}
                  placeholder={t.loan.eG51025}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>
                  <ShieldCheck size={12} className="text-primary" />
                  {t.loan.prepaymentPolicy}
                </label>

                <select
                  value={prepaymentPolicy}
                  onChange={(e) =>
                    setPrepaymentPolicy(
                      Number(e.target.value) as PrepaymentPolicyValue,
                    )
                  }
                  disabled={lockedScheduleFields}
                  className={inputClass}
                >
                  <option value={PrepaymentPolicy.NotAllowed}>
                    {t.loan.noPrepayment}
                  </option>
                  <option value={PrepaymentPolicy.AllowWithoutRecalculation}>
                    {t.loan.prepaymentAllowedScheduleNotRecalculated}
                  </option>
                  <option value={PrepaymentPolicy.AllowAndRecalculateSchedule}>
                    {t.loan.prepaymentAllowedScheduleRecalculated}
                  </option>
                </select>
              </div>
            </div>

            <label
              className={`flex items-center justify-between gap-3 rounded-lg
              bg-surface 
              border border-line 
              p-4 ${
                lockedScheduleFields
                  ? "opacity-60 cursor-not-allowed"
                  : "cursor-pointer"
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-ink">
                  {t.loan.calculateInterestByActualDays}
                </p>

                <p className="text-sm font-medium text-muted mt-1">
                  {t.loan.forPaymentPeriodsOfDifferentLengths}
                </p>
              </div>

              <input
                type="checkbox"
                checked={isInterestAccruedDaily}
                disabled={lockedScheduleFields}
                onChange={(e) => setIsInterestAccruedDaily(e.target.checked)}
                className="h-5 w-5 accent-primary"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className={labelClass}>
                  <BadgePercent size={12} className="text-primary" />
                  {t.loan.allocationOrder}
                </label>

                <select
                  value={allocationStrategy ?? ""}
                  onChange={(e) =>
                    setAllocationStrategy(
                      e.target.value === ""
                        ? null
                        : (Number(
                            e.target.value,
                          ) as PaymentAllocationStrategyValue),
                    )
                  }
                  className={inputClass}
                >
                  <option value="">{t.loan.automatic}</option>
                  <option
                    value={
                      PaymentAllocationStrategy.FeePenaltyInterestPrincipal
                    }
                  >
                    {t.loan.feePenaltyInterestPrincipal}
                  </option>
                  <option value={PaymentAllocationStrategy.InterestPrincipal}>
                    {t.loan.interestPrincipal}
                  </option>
                  <option value={PaymentAllocationStrategy.PrincipalInterest}>
                    {t.loan.principalInterest}
                  </option>
                </select>
              </div>

              <div className="space-y-2">
                <label className={labelClass}>{t.loan.lateFee}</label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={lateFeeRate}
                  onChange={(e) => setLateFeeRate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="space-y-2">
                <label className={labelClass}>{t.loan.prepaymentFee}</label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={prepaymentFeeRate}
                  onChange={(e) => setPrepaymentFeeRate(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div
              className="relative overflow-hidden space-y-3 p-4 bg-surface border border-line rounded-lg"
            >
              <div className="flex items-center justify-between gap-3">
                <label className={labelClass}>
                  <BellRing size={13} className="text-primary" />
                  {t.loan.loanReminders}
                </label>

                <button
                  type="button"
                  onClick={() => setIsRecurringReminder(!isRecurringReminder)}
                  className={`relative w-12 h-7 rounded-full transition-all border ${
                    isRecurringReminder
                      ? "bg-primary border-primary"
                      : "bg-subtle border-line  "
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full transition-all  ${
                      isRecurringReminder
                        ? "translate-x-5 bg-surface"
                        : "translate-x-0 bg-primary "
                    }`}
                  />
                </button>
              </div>

              {isRecurringReminder && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted">
                      {t.loan.remindInAdvance}
                    </label>

                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        value={reminderBeforeDays}
                        onChange={(e) => setReminderBeforeDays(e.target.value)}
                        className={`${inputClass} pr-12`}
                      />

                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-primary font-semibold">
                        {t.common.days}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted">
                      {t.loan.reminderFrequency}
                    </label>

                    <select
                      value={reminderFrequency}
                      onChange={(e) =>
                        setReminderFrequency(
                          Number(e.target.value) as ReminderFrequencyValue,
                        )
                      }
                      className={inputClass}
                    >
                      <option value={ReminderFrequency.Daily}>{t.common.daily}</option>
                      <option value={ReminderFrequency.Weekly}>
                        {t.common.weekly}
                      </option>
                      <option value={ReminderFrequency.Monthly}>
                        {t.common.monthly}
                      </option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className={labelClass}>
                <MessageSquare size={12} className="text-primary" />
                {t.common.note}
              </label>

              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className={`${inputClass} resize-none`}
                placeholder={t.common.note}
              />
            </div>
          </div>

          <div className="relative z-10 p-5 border-t border-line bg-subtle shrink-0">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="w-full py-4 rounded-lg bg-primary hover:bg-primary-strong disabled:opacity-60 disabled:cursor-not-allowed text-on-primary font-semibold text-xs transition-all"
            >
              {loading ? t.common.loading : t.common.save}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
