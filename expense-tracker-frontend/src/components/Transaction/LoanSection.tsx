import {
  Percent,
  Timer,
  CircleDollarSign,
  Calculator,
  BellRing,
  Building2,
  CalendarDays,
  Landmark,
  ShieldCheck,
} from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";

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

import type { LoanScheduleRow } from "../../hook/useLoanCalculator";
import { formatMoney } from "../../utils/formatMoney";
import { formatDay } from "../../utils/formatDate";

interface LoanSectionProps {
  person: string;
  setPerson: (val: string) => void;

  counterPartyType: LoanCounterPartyTypeValue;
  setCounterPartyType: (val: LoanCounterPartyTypeValue) => void;

  interestRate: string;
  setInterestRate: (val: string) => void;

  interestUnit: InterestUnitValue;
  setInterestUnit: (val: InterestUnitValue) => void;

  loanDuration: string;
  setLoanDuration: (val: string) => void;

  durationUnit: DurationUnitValue;
  setDurationUnit: (val: DurationUnitValue) => void;

  repaymentMethod: RepaymentMethodValue;
  setRepaymentMethod: (val: RepaymentMethodValue) => void;

  prepaymentPolicy: PrepaymentPolicyValue;
  setPrepaymentPolicy: (val: PrepaymentPolicyValue) => void;

  allocationStrategy: PaymentAllocationStrategyValue | null;
  setAllocationStrategy: (val: PaymentAllocationStrategyValue | null) => void;

  lateFeeRate: string;
  setLateFeeRate: (val: string) => void;

  prepaymentFeeRate: string;
  setPrepaymentFeeRate: (val: string) => void;

  paymentDayOfMonth: string;
  setPaymentDayOfMonth: (val: string) => void;

  isInterestAccruedDaily: boolean;
  setIsInterestAccruedDaily: (val: boolean) => void;

  isRecurringReminder: boolean;
  setIsRecurringReminder: (val: boolean) => void;

  reminderBeforeDays: string;
  setReminderBeforeDays: (val: string) => void;

  reminderFrequency: ReminderFrequencyValue;
  setReminderFrequency: (val: ReminderFrequencyValue) => void;

  schedule: LoanScheduleRow[];
  currency: string;
  onOpenSchedule: () => void;
}

export default function LoanSection({
  person,
  setPerson,

  counterPartyType,
  setCounterPartyType,

  interestRate,
  setInterestRate,
  interestUnit,
  setInterestUnit,

  loanDuration,
  setLoanDuration,
  durationUnit,
  setDurationUnit,

  repaymentMethod,
  setRepaymentMethod,

  prepaymentPolicy,
  setPrepaymentPolicy,

  allocationStrategy,
  setAllocationStrategy,

  lateFeeRate,
  setLateFeeRate,

  prepaymentFeeRate,
  setPrepaymentFeeRate,

  paymentDayOfMonth,
  setPaymentDayOfMonth,

  isInterestAccruedDaily,
  setIsInterestAccruedDaily,

  isRecurringReminder,
  setIsRecurringReminder,
  reminderBeforeDays,
  setReminderBeforeDays,
  reminderFrequency,
  setReminderFrequency,

  schedule,
  currency,
  onOpenSchedule,
}: LoanSectionProps) {
  const { t } = useTranslation();

  const totalPrincipal = schedule.reduce(
    (sum, row) => sum + Number(row.principalAmount || 0),
    0,
  );

  const totalInterest = schedule.reduce(
    (sum, row) => sum + Number(row.interestAmount || 0),
    0,
  );

  const totalPayable = schedule.reduce(
    (sum, row) => sum + Number(row.totalAmount || 0),
    0,
  );

  const periodicPayment = schedule[0]?.totalAmount ?? 0;

  const principalPercent =
    totalPayable > 0 ? (totalPrincipal / totalPayable) * 100 : 0;

  const lastSchedule =
    schedule.length > 0 ? schedule[schedule.length - 1] : null;

  const inputClass =
    "w-full bg-surface text-ink border border-line p-4 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30 transition-all placeholder:text-muted";

  const selectClass =
    "bg-subtle text-ink border border-line px-4 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30 transition-all";

  const isNoInterest = repaymentMethod === RepaymentMethod.NoInterest;

  return (
    <div className="space-y-5">
      {/* Đối tượng vay/cho vay */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
            <Building2 size={12} className="text-primary" />
            {t.loan.party}
          </label>

          <input
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            placeholder={t.loan.nameOfThePersonBankOr}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
            <Landmark size={12} className="text-primary" />
            {t.loan.typeOfParty}
          </label>

          <select
            value={counterPartyType}
            onChange={(e) =>
              setCounterPartyType(
                Number(e.target.value) as LoanCounterPartyTypeValue,
              )
            }
            className={`w-full ${selectClass} py-4`}
          >
            <option value={LoanCounterPartyType.Personal}>{t.common.person}</option>
            <option value={LoanCounterPartyType.Bank}>{t.common.bank}</option>
            <option value={LoanCounterPartyType.Merchant}>{t.loan.shop}</option>
            <option value={LoanCounterPartyType.Other}>{t.common.other}</option>
          </select>
        </div>
      </div>

      {/* Phương thức trả nợ */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
          <Calculator size={12} className="text-primary" />
          {t.common.repaymentMethod}
        </label>

        <select
          value={repaymentMethod}
          onChange={(e) =>
            setRepaymentMethod(Number(e.target.value) as RepaymentMethodValue)
          }
          className={`w-full ${selectClass} py-4`}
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
          <option value={RepaymentMethod.EqualPayment}>{t.loan.equalInstalments}</option>
          <option value={RepaymentMethod.InterestOnly}>
            {t.loan.regularInterestPrincipalAtTheEnd}
          </option>
        </select>
      </div>

      {/* Lãi suất */}
      <div className="relative overflow-hidden">

        <div className="relative z-10 space-y-2">
          <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
            <Percent size={12} className="text-primary" />
            {t.loan.interestRate}
          </label>

          <div className="flex gap-2">
            <div className="relative flex-[2]">
              <input
                type="number"
                min="0"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                disabled={isNoInterest}
                className={`${inputClass} pr-10 disabled:opacity-60 disabled:cursor-not-allowed`}
              />

              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-primary font-semibold">
                %
              </span>
            </div>

            <select
              value={interestUnit}
              onChange={(e) =>
                setInterestUnit(Number(e.target.value) as InterestUnitValue)
              }
              disabled={isNoInterest}
              className="flex-1 bg-primary text-on-primary px-4 rounded-lg text-sm font-medium outline-none hover:bg-primary-strong transition-all disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value={InterestUnit.PercentPerYear}>
                {t.loan.perYear}
              </option>
              <option value={InterestUnit.PercentPerMonth}>
                {t.loan.perMonth}
              </option>
              <option value={InterestUnit.PercentPerDay}>{t.loan.day3}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Thời hạn */}
      <div className="relative z-10">
        <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
          <Timer size={12} className="text-primary" />
          {t.loan.term}
        </label>

        <div className="flex gap-2">
          <input
            type="number"
            min="1"
            value={loanDuration}
            onChange={(e) => setLoanDuration(e.target.value)}
            className={`flex-[2] ${inputClass}`}
          />

          <select
            value={durationUnit}
            onChange={(e) =>
              setDurationUnit(Number(e.target.value) as DurationUnitValue)
            }
            className={`flex-1 ${selectClass}`}
          >
            <option value={DurationUnit.Year}>{t.loan.year}</option>
            <option value={DurationUnit.Month}>{t.loan.month}</option>
            <option value={DurationUnit.Day}>{t.loan.day}</option>
          </select>
        </div>

        {durationUnit === DurationUnit.Day &&
          repaymentMethod !== RepaymentMethod.NoInterest &&
          repaymentMethod !== RepaymentMethod.SinglePayment && (
            <p className="mt-2 text-sm font-medium text-primary">
              {t.loan.termsInDaysAreOnlyAvailable2}
            </p>
          )}
      </div>

      {/* Cấu hình nâng cao */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
            <CalendarDays size={12} className="text-primary" />
            {t.loan.paymentDayOfTheMonth}
          </label>

          <input
            type="number"
            min="1"
            max="31"
            value={paymentDayOfMonth}
            onChange={(e) => setPaymentDayOfMonth(e.target.value)}
            placeholder={t.loan.eG51025}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted flex items-center gap-2 ml-1">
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
            className={`w-full ${selectClass} py-4`}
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

      {/* Lãi tính theo ngày */}
      <label
        className="flex items-center justify-between gap-3 rounded-lg bg-surface border border-line p-4 cursor-pointer"
      >
        <div>
          <p className="text-sm font-semibold text-ink">
            {t.loan.calculateInterestByActualDays}
          </p>
          <p className="text-sm font-medium text-muted mt-1">
            {t.loan.suitsBankLoansOrUnevenPayment}
          </p>
        </div>

        <input
          type="checkbox"
          checked={isInterestAccruedDaily}
          onChange={(e) => setIsInterestAccruedDaily(e.target.checked)}
          className="h-5 w-5 accent-primary"
        />
      </label>

      {/* Phí/phạt */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-2">
          <label className="text-sm font-medium text-muted ml-1">
            {t.loan.allocationOrder}
          </label>

          <select
            value={allocationStrategy ?? ""}
            onChange={(e) =>
              setAllocationStrategy(
                e.target.value === ""
                  ? null
                  : (Number(e.target.value) as PaymentAllocationStrategyValue),
              )
            }
            className={`w-full ${selectClass} py-4`}
          >
            <option value="">{t.loan.automatic}</option>
            <option
              value={PaymentAllocationStrategy.FeePenaltyInterestPrincipal}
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
          <label className="text-sm font-medium text-muted ml-1">
            {t.loan.lateFee}
          </label>

          <input
            type="number"
            min="0"
            value={lateFeeRate}
            onChange={(e) => setLateFeeRate(e.target.value)}
            className={inputClass}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-muted ml-1">
            {t.loan.prepaymentFee}
          </label>

          <input
            type="number"
            min="0"
            value={prepaymentFeeRate}
            onChange={(e) => setPrepaymentFeeRate(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {/* Nhắc hạn */}
      <div
        className="rounded-xl bg-surface border border-line p-4 space-y-4"
      >
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-ink flex items-center gap-2">
              <BellRing size={16} className="text-primary" />
              {t.loan.loanReminders}
            </p>
            <p className="text-sm font-medium text-muted mt-1">
              {t.loan.youGetANotificationBeforeThe}
            </p>
          </div>

          <input
            type="checkbox"
            checked={isRecurringReminder}
            onChange={(e) => setIsRecurringReminder(e.target.checked)}
            className="h-5 w-5 accent-primary"
          />
        </label>

        {isRecurringReminder && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="number"
              min="0"
              value={reminderBeforeDays}
              onChange={(e) => setReminderBeforeDays(e.target.value)}
              placeholder={t.loan.daysToRemindInAdvance}
              className={inputClass}
            />

            <select
              value={reminderFrequency}
              onChange={(e) =>
                setReminderFrequency(
                  Number(e.target.value) as ReminderFrequencyValue,
                )
              }
              className={`w-full ${selectClass} py-4`}
            >
              <option value={ReminderFrequency.Daily}>{t.common.daily}</option>
              <option value={ReminderFrequency.Weekly}>{t.common.weekly}</option>
              <option value={ReminderFrequency.Monthly}>{t.common.monthly}</option>
            </select>
          </div>
        )}
      </div>

      {/* Kết quả tính toán */}
      {schedule.length > 0 && (
        <div
          className="relative z-10 mt-4 overflow-hidden rounded-xl bg-primary-soft text-ink border border-line p-5 zoom-in"
        >

          <div className="relative z-10 flex justify-between items-start mb-6 gap-4">
            <div>
              <p className="text-xs text-muted font-semibold mb-1 flex items-center gap-1">
                <CircleDollarSign size={10} className="text-muted" />
                {t.loan.periodicPayment}
              </p>

              <p className="text-2xl font-semibold text-ink">
                {formatMoney(periodicPayment, currency)}
              </p>

              {lastSchedule && (
                <p className="mt-1 text-sm font-medium text-muted">
                  {t.loan.finalInstalment}{" "}
                  {formatDay(lastSchedule.dueDate)}
                </p>
              )}
            </div>

            <div className="text-right">
              <p className="text-xs text-muted font-semibold mb-1">
                {t.loan.totalInterest}
              </p>

              <p className="text-lg font-semibold text-primary">
                +{formatMoney(totalInterest, currency)}
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="h-2.5 w-full bg-surface rounded-full flex overflow-hidden border border-line">
              <div
                className="h-full bg-primary"
                style={{ width: `${principalPercent}%` }}
              />
              <div
                className="h-full bg-primary/40"
                style={{ width: `${100 - principalPercent}%` }}
              />
            </div>

            <div className="flex justify-between text-sm font-medium text-muted">
              <span>{t.loan.principal3} {formatMoney(totalPrincipal, currency)}</span>
              <span>{t.loan.interest2} {formatMoney(totalInterest, currency)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSchedule}
            className="relative z-10 mt-5 w-full rounded-lg border border-line bg-surface py-3 text-sm font-medium hover:bg-subtle transition-all flex items-center justify-center gap-2"
          >
            <Calculator size={15} />
            {t.loan.viewRepaymentSchedule}
          </button>
        </div>
      )}
    </div>
  );
}
