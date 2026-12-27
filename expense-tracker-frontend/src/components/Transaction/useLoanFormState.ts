import { useTranslation } from "../../hook/useTranslation";
import { useCallback, useState } from "react";

import {
  InterestUnit,
  DurationUnit,
  ReminderFrequency,
  LoanCounterPartyType,
  RepaymentMethod,
  PrepaymentPolicy,
  type InterestUnit as InterestUnitValue,
  type DurationUnit as DurationUnitValue,
  type ReminderFrequency as ReminderFrequencyValue,
  type LoanCounterPartyType as LoanCounterPartyTypeValue,
  type RepaymentMethod as RepaymentMethodValue,
  type PrepaymentPolicy as PrepaymentPolicyValue,
  type PaymentAllocationStrategy as PaymentAllocationStrategyValue,
} from "../../types/enum";
import type { LoanFormPayload, LoanInitialData } from "./transactionFormTypes";

/** State của phần khoản vay trong TransactionForm. */
export function useLoanFormState() {
  const { t } = useTranslation();
  const [person, setPerson] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [interestUnit, setInterestUnit] = useState<InterestUnitValue>(
    InterestUnit.PercentPerYear,
  );
  const [loanDuration, setLoanDuration] = useState("");
  const [durationUnit, setDurationUnit] = useState<DurationUnitValue>(
    DurationUnit.Month,
  );
  const [isRecurringReminder, setIsRecurringReminder] = useState(false);
  const [reminderBeforeDays, setReminderBeforeDays] = useState("");
  const [reminderFrequency, setReminderFrequency] =
    useState<ReminderFrequencyValue>(ReminderFrequency.Monthly);
  const [counterPartyType, setCounterPartyType] =
    useState<LoanCounterPartyTypeValue>(LoanCounterPartyType.Personal);

  const [repaymentMethod, setRepaymentMethod] = useState<RepaymentMethodValue>(
    RepaymentMethod.NoInterest,
  );

  const [prepaymentPolicy, setPrepaymentPolicy] =
    useState<PrepaymentPolicyValue>(PrepaymentPolicy.NotAllowed);

  const [allocationStrategy, setAllocationStrategy] =
    useState<PaymentAllocationStrategyValue | null>(null);

  const [lateFeeRate, setLateFeeRate] = useState("");
  const [prepaymentFeeRate, setPrepaymentFeeRate] = useState("");
  const [paymentDayOfMonth, setPaymentDayOfMonth] = useState("");

  const [isInterestAccruedDaily, setIsInterestAccruedDaily] = useState(false);

  const handleRepaymentMethodChange = (value: RepaymentMethodValue) => {
    setRepaymentMethod(value);

    if (value === RepaymentMethod.NoInterest) {
      setInterestRate("0");
    }
  };

  // Chỉ gọi setter nên giữ tham chiếu ổn định, dùng được trong useEffect.
  const load = useCallback((loan: LoanInitialData) => {
    setPerson(loan.counterPartyName || "");

    setCounterPartyType(
      loan.counterPartyType ?? LoanCounterPartyType.Personal,
    );

    setInterestRate(
      loan.interestRate !== undefined && loan.interestRate !== null
        ? loan.interestRate.toString()
        : "",
    );

    setInterestUnit(loan.interestUnit ?? InterestUnit.PercentPerMonth);

    setLoanDuration(
      loan.duration !== undefined && loan.duration !== null
        ? loan.duration.toString()
        : "",
    );

    setDurationUnit(loan.durationUnit ?? DurationUnit.Month);

    setRepaymentMethod(loan.repaymentMethod ?? RepaymentMethod.NoInterest);

    setPrepaymentPolicy(
      loan.prepaymentPolicy ?? PrepaymentPolicy.NotAllowed,
    );

    setAllocationStrategy(loan.allocationStrategy ?? null);

    setLateFeeRate(
      loan.lateFeeRate !== undefined && loan.lateFeeRate !== null
        ? loan.lateFeeRate.toString()
        : "",
    );

    setPrepaymentFeeRate(
      loan.prepaymentFeeRate !== undefined &&
        loan.prepaymentFeeRate !== null
        ? loan.prepaymentFeeRate.toString()
        : "",
    );

    setPaymentDayOfMonth(
      loan.paymentDayOfMonth !== undefined &&
        loan.paymentDayOfMonth !== null
        ? loan.paymentDayOfMonth.toString()
        : "",
    );

    setIsInterestAccruedDaily(loan.isInterestAccruedDaily ?? false);

    setIsRecurringReminder(loan.isRecurringReminder ?? false);

    setReminderBeforeDays(
      loan.reminderBeforeDays !== undefined &&
        loan.reminderBeforeDays !== null
        ? loan.reminderBeforeDays.toString()
        : "",
    );

    setReminderFrequency(
      loan.reminderFrequency ?? ReminderFrequency.Monthly,
    );
  }, []);

  const reset = () => {
    setPerson("");
    setInterestRate("");
    setInterestUnit(InterestUnit.PercentPerYear);

    setLoanDuration("");
    setDurationUnit(DurationUnit.Month);

    setCounterPartyType(LoanCounterPartyType.Personal);

    setRepaymentMethod(RepaymentMethod.NoInterest);
    setPrepaymentPolicy(PrepaymentPolicy.NotAllowed);
    setAllocationStrategy(null);

    setLateFeeRate("");
    setPrepaymentFeeRate("");
    setPaymentDayOfMonth("");
    setIsInterestAccruedDaily(false);

    setIsRecurringReminder(false);
    setReminderBeforeDays("");
    setReminderFrequency(ReminderFrequency.Monthly);
  };

  /** Trả thông báo lỗi, hoặc null nếu hợp lệ. */
  const validate = (): string | null => {
    if (!person.trim()) {
      return t.loan.enterTheNameOfTheOther;
    }

    if (!loanDuration || Number(loanDuration) <= 0) {
      return t.loan.enterAValidTerm;
    }

    if (
      durationUnit === DurationUnit.Day &&
      repaymentMethod !== RepaymentMethod.NoInterest &&
      repaymentMethod !== RepaymentMethod.SinglePayment
    ) {
      return t.loan.termsInDaysAreOnlyAvailable3;
    }

    if (
      repaymentMethod !== RepaymentMethod.NoInterest &&
      Number(interestRate || 0) < 0
    ) {
      return t.loan.theInterestRateIsNotValid;
    }

    if (
      repaymentMethod !== RepaymentMethod.NoInterest &&
      interestRate === ""
    ) {
      return t.loan.enterTheInterestRate;
    }

    if (
      paymentDayOfMonth !== "" &&
      (Number(paymentDayOfMonth) < 1 || Number(paymentDayOfMonth) > 31)
    ) {
      return t.loan.theMonthlyPaymentDayMustBe2;
    }

    if (lateFeeRate !== "" && Number(lateFeeRate) < 0) {
      return t.loan.theLateFeeIsNotValid2;
    }

    if (prepaymentFeeRate !== "" && Number(prepaymentFeeRate) < 0) {
      return t.loan.thePrepaymentFeeIsNotValid2;
    }

    if (reminderBeforeDays !== "" && Number(reminderBeforeDays) < 0) {
      return t.loan.theNumberOfDaysToRemind2;
    }

    return null;
  };

  const toPayload = (): LoanFormPayload => {
    return {
      counterPartyType,
      counterPartyName: person.trim(),

      interestRate:
        repaymentMethod === RepaymentMethod.NoInterest
          ? 0
          : Number(interestRate || 0),
      interestUnit,

      duration: Number(loanDuration || 0),
      durationUnit,

      repaymentMethod,
      prepaymentPolicy,
      allocationStrategy,
      lateFeeRate: lateFeeRate !== "" ? Number(lateFeeRate) : null,
      prepaymentFeeRate:
        prepaymentFeeRate !== "" ? Number(prepaymentFeeRate) : null,
      paymentDayOfMonth:
        paymentDayOfMonth !== "" ? Number(paymentDayOfMonth) : null,

      isInterestAccruedDaily,

      isRecurringReminder,
      reminderBeforeDays:
        reminderBeforeDays !== "" ? Number(reminderBeforeDays) : 0,
      reminderFrequency,
    };
  };

  return {
    setPerson,
    load,
    reset,
    validate,
    toPayload,
    /** Truyền thẳng vào LoanSection. */
    sectionProps: {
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
      setRepaymentMethod: handleRepaymentMethodChange,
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
    },
  };
}
