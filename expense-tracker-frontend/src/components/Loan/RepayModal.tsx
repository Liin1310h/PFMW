import { fillText, getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { X, Eye, CalendarDays, WalletCards } from "lucide-react";
import toast from "react-hot-toast";

import {
  repayLoan,
  type LoanResponse,
  type RepayLoanPayload,
} from "../../services/loanService";

import { getAccounts } from "../../services/accountsService";
import { useTranslation } from "../../hook/useTranslation";

import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";

import ModalPortal from "../Base/ModalPortal";
import { RepaymentModal } from "./RepaymentModal";
import { formatMoney } from "../../utils/formatMoney";
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  PREPAYMENT_POLICY,
  buildRepaymentPreview,
  formatDate,
  getScheduleUnpaidAmount,
  getScheduleUnpaidFee,
  getScheduleUnpaidInterest,
  getScheduleUnpaidPenalty,
  getScheduleUnpaidPrincipal,
  resolvePrepaymentPolicy,
  sumFirstSchedules,
} from "./loanModalHelpers";

type AccountOption = Awaited<
  ReturnType<typeof getAccounts>
>["accounts"][number];

interface RepayModalProps {
  loan: LoanResponse | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function RepayModal({
  loan,
  onClose,
  onSuccess,
}: RepayModalProps) {
  const { t } = useTranslation();
  // Khoản cho vay: người kia trả cho mình, tiền vào tài khoản của mình.
  const lending = Boolean(loan?.isLending);
  const verb = lending ? t.loan.collect2 : t.loan.pay;

  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);

  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountId, setAccountId] = useState<number | "">("");

  const currency = loan?.currency || "VND";

  const prepaymentPolicy = useMemo(() => {
    return resolvePrepaymentPolicy(loan?.prepaymentPolicy);
  }, [loan?.prepaymentPolicy]);

  const isNotAllowed = prepaymentPolicy === PREPAYMENT_POLICY.NotAllowed;

  const isAllowWithoutRecalculation =
    prepaymentPolicy === PREPAYMENT_POLICY.AllowWithoutRecalculation;

  const isAllowAndRecalculateSchedule =
    prepaymentPolicy === PREPAYMENT_POLICY.AllowAndRecalculateSchedule;

  const schedules = useMemo(() => {
    return [...(loan?.schedules ?? [])].sort((a, b) => {
      if (a.period !== b.period) return a.period - b.period;

      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }, [loan?.schedules]);

  const unpaidSchedules = useMemo(() => {
    return schedules.filter((schedule) => {
      return getScheduleUnpaidAmount(schedule) > 0;
    });
  }, [schedules]);

  const currentSchedule = unpaidSchedules[0] ?? null;

  const currentScheduleUnpaidAmount = currentSchedule
    ? getScheduleUnpaidAmount(currentSchedule)
    : 0;

  const totalUnpaidAmount = useMemo(() => {
    return unpaidSchedules.reduce(
      (sum, schedule) => sum + getScheduleUnpaidAmount(schedule),
      0,
    );
  }, [unpaidSchedules]);

  const nextThreePeriodsAmount = useMemo(() => {
    return sumFirstSchedules(unpaidSchedules, 3);
  }, [unpaidSchedules]);

  const maxPayableAmount = isNotAllowed
    ? currentScheduleUnpaidAmount
    : totalUnpaidAmount;

  const rawAmount = parseInputToNumber(amount, currency);

  const selectedAccount = useMemo(() => {
    if (!accountId) return null;

    return accounts.find((account) => account.id === Number(accountId)) ?? null;
  }, [accountId, accounts]);

  const repaymentPreview = useMemo(() => {
    if (!isAllowWithoutRecalculation) return [];

    return buildRepaymentPreview(rawAmount, unpaidSchedules);
  }, [isAllowWithoutRecalculation, rawAmount, unpaidSchedules]);

  const remainingAfterPayment = Math.max(0, totalUnpaidAmount - rawAmount);

  const amountError = useMemo(() => {
    if (isAllowAndRecalculateSchedule) {
      return t.loan.prepaymentWithARecalculatedScheduleIs;
    }

    if (!currentSchedule) return "";

    if (rawAmount > maxPayableAmount) {
      if (isNotAllowed) {
        return fillText(t.loan.thisLoanDoesNotAllowPrepayment, verb, formatMoney(
          currentScheduleUnpaidAmount,
          currency,
        ));
      }

      return fillText(t.loan.theAmountToCannotBeMore, verb, formatMoney(
        maxPayableAmount,
        currency,
      ));
    }

    return "";
  }, [
    isAllowAndRecalculateSchedule,
    currentSchedule,
    rawAmount,
    maxPayableAmount,
    isNotAllowed,
    currentScheduleUnpaidAmount,
    currency,
    verb,
    t,
  ]);

  const canSubmit =
    !!loan &&
    !!accountId &&
    !!currentSchedule &&
    rawAmount > 0 &&
    rawAmount <= maxPayableAmount &&
    !amountError &&
    !loading &&
    unpaidSchedules.length > 0 &&
    !isAllowAndRecalculateSchedule;

  const loadAccounts = useCallback(async () => {
    try {
      const data = await getAccounts();

      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch (error) {
      console.error("Load accounts error:", error);

      setAccounts([]);
      toast.error(getT().common.couldNotLoadYourAccounts);
    }
  }, []);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void loadAccounts();
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [loadAccounts]);

  useEffect(() => {
    setAccountId("");

    if (!currentSchedule) {
      setAmount("");
      return;
    }

    setAmount(
      formatNumberForInput(
        getScheduleUnpaidAmount(currentSchedule),
        currency,
      ),
    );
  }, [loan?.id, currentSchedule?.id, currency]);

  const fillAmount = useCallback(
    (value: number) => {
      const safeValue = Math.max(0, Math.min(value, maxPayableAmount));

      setAmount(formatNumberForInput(safeValue, currency));
    },
    [currency, maxPayableAmount],
  );

  const handleAmountChange = (value: string) => {
    const formatted = formatInputByCurrency(value, currency);
    const nextRaw = parseInputToNumber(formatted, currency);

    if (nextRaw > maxPayableAmount) {
      setAmount(formatNumberForInput(maxPayableAmount, currency));
      return;
    }

    setAmount(formatted);
  };

  const handleSubmit = async () => {
    if (!loan) return;

    if (isAllowAndRecalculateSchedule) {
      toast.error(
        t.loan.prepaymentWithARecalculatedScheduleIs2,
      );
      return;
    }

    if (unpaidSchedules.length === 0 || !currentSchedule) {
      toast.error(t.loan.thisLoanHasNoInstalmentsLeft);
      return;
    }

    if (!rawAmount || rawAmount <= 0) {
      toast.error(t.loan.enterAValidAmount);
      return;
    }

    if (rawAmount > maxPayableAmount) {
      toast.error(
        fillText(t.loan.theAmountToIsMoreThan, verb, formatMoney(maxPayableAmount, currency)),
      );
      return;
    }

    if (!accountId) {
      toast.error(lending ? t.loan.chooseTheAccountThatReceivesThe : t.loan.chooseTheAccountToPayFrom);
      return;
    }

    try {
      setLoading(true);

      const payload: RepayLoanPayload = {
        loanId: loan.id,
        accountId: Number(accountId),
        amount: rawAmount,
        currency,
        period: currentSchedule.period,
        transactionDate: new Date().toISOString(),
        note:
          isAllowWithoutRecalculation && rawAmount > currentScheduleUnpaidAmount
            ? lending
              ? fillText(t.loan.prepaidFromInstalment, loan.counterPartyName, currentSchedule.period)
              : fillText(t.loan.prepaidFromInstalmentTo, currentSchedule.period, loan.counterPartyName)
            : lending
              ? fillText(t.loan.collectedInstalmentFrom, currentSchedule.period, loan.counterPartyName)
              : fillText(t.loan.paidInstalmentTo, currentSchedule.period, loan.counterPartyName),
      };

      await repayLoan(payload);

      toast.success(lending ? t.loan.collectionRecorded : t.loan.paymentRecorded);

      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error(error);
      toast.error(getErrorMessage(error, lending ? t.loan.couldNotRecordTheCollection : t.loan.couldNotRecordThePayment));
    } finally {
      setLoading(false);
    }
  };

  if (!loan) return null;

  return (
    <>
      <ModalPortal onClose={loading ? undefined : onClose}>
      <div className="absolute inset-0 bg-scrim flex items-center justify-center p-4">
        <div
          className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl bg-surface border border-line shadow-overlay p-6"
        >

          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="absolute top-3 right-3 z-20 h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center"
          >
            <X size={18} />
          </button>

          <div className="relative z-10">
            <h2 className="mt-1 text-lg font-semibold mb-4 text-ink">
              {lending ? t.loan.collectTitle : t.loan.repayTitle}
            </h2>

            <div
              className="space-y-2 mb-4 rounded-lg bg-surface border border-line p-4"
            >
              <p className="text-sm text-muted font-normal">
                {lending ? t.loan.owesYou : t.loan.youOwe2}:{" "}
                <span className="font-semibold text-ink">
                  {loan.counterPartyName}
                </span>
              </p>

              <p className="text-sm text-muted font-normal">
                {t.loan.principalLeft2}{" "}
                <span className="font-semibold text-primary">
                  {formatMoney(loan.remainingPrincipalAmount, currency)}
                </span>
              </p>

              <p className="text-sm text-muted font-normal">
                {t.loan.totalLeftTo} {verb} {t.loan.onSchedule}{" "}
                <span className="font-semibold text-primary">
                  {formatMoney(totalUnpaidAmount, currency)}
                </span>
              </p>
            </div>

            {currentSchedule ? (
              <div
                className="mb-4 rounded-lg bg-subtle border border-line p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-muted">
                      {t.loan.instalmentTo} {verb} {t.loan.now}
                    </p>

                    <p className="mt-1 text-lg font-semibold text-ink">
                      {t.loan.instalment} {currentSchedule.period}
                    </p>

                    <p className="mt-1 text-xs text-muted font-medium flex items-center gap-1">
                      <CalendarDays size={13} />
                      {t.loan.due2} {formatDate(currentSchedule.dueDate)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-medium text-muted">
                      {t.loan.to} {verb} {t.loan.thisTime}
                    </p>

                    <p className="mt-1 text-lg font-semibold text-primary">
                      {formatMoney(currentScheduleUnpaidAmount, currency)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4">
                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-sm font-medium text-muted">
                      {t.loan.principalLeft3}
                    </p>
                    <p className="text-sm font-semibold text-ink">
                      {formatMoney(
                        getScheduleUnpaidPrincipal(currentSchedule),
                        currency,
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl bg-surface p-3">
                    <p className="text-sm font-medium text-muted">
                      {t.loan.interestLeft}
                    </p>
                    <p className="text-sm font-semibold text-ink">
                      {formatMoney(
                        getScheduleUnpaidInterest(currentSchedule),
                        currency,
                      )}
                    </p>
                  </div>

                  {(getScheduleUnpaidFee(currentSchedule) > 0 ||
                    getScheduleUnpaidPenalty(currentSchedule) > 0) && (
                    <>
                      <div className="rounded-xl bg-surface p-3">
                        <p className="text-sm font-medium text-muted">
                          {t.loan.feesLeft}
                        </p>
                        <p className="text-sm font-semibold text-ink">
                          {formatMoney(
                            getScheduleUnpaidFee(currentSchedule),
                            currency,
                          )}
                        </p>
                      </div>

                      <div className="rounded-xl bg-surface p-3">
                        <p className="text-sm font-medium text-muted">
                          {t.loan.penaltiesLeft}
                        </p>
                        <p className="text-sm font-semibold text-ink">
                          {formatMoney(
                            getScheduleUnpaidPenalty(currentSchedule),
                            currency,
                          )}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {isNotAllowed && (
                  <p className="mt-3 text-sm font-medium text-muted">
                    {t.loan.thisLoanDoesNotAllowPrepayment2} {verb}{" "}
                    {t.loan.atMostWhatIsLeftOf} {currentSchedule.period}.
                  </p>
                )}

                {isAllowWithoutRecalculation && (
                  <p className="mt-3 text-sm font-medium text-muted">
                    {t.loan.thisLoanAllowsPrepaymentWithoutRecalculating}
                  </p>
                )}

                {isAllowAndRecalculateSchedule && (
                  <p className="mt-3 text-sm font-medium text-primary">
                    {t.loan.prepaymentWithARecalculatedScheduleIs}
                  </p>
                )}
              </div>
            ) : (
              <p className="mb-4 text-xs text-muted font-medium">
                {t.loan.thisLoanHasNoInstalmentsLeft2}
              </p>
            )}

            <div className="space-y-2 mb-3">
              <label className="text-sm font-medium text-muted ml-1">
                {lending ? t.loan.accountThatReceivesTheMoney : t.loan.accountToPayFrom}
              </label>

              <div className="relative">
                <WalletCards
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-primary"
                />

                <select
                  value={accountId}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAccountId(value === "" ? "" : Number(value));
                  }}
                  className="w-full pl-11 pr-3 py-3 rounded-lg bg-surface text-ink border border-line outline-none focus:ring-2 focus:ring-primary/30 font-medium"
                >
                  <option value="" className="bg-surface text-ink">
                    {t.common.chooseAnAccount}
                  </option>

                  {accounts.map((account) => (
                    <option
                      key={account.id}
                      value={account.id}
                      className="bg-surface text-ink"
                    >
                      {account.name} -{" "}
                      {formatMoney(account.balance, account.currency)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedAccount && selectedAccount.currency !== currency && (
                <p className="text-sm font-medium text-muted ml-1">
                  {t.loan.thisAccountUses} {selectedAccount.currency}{t.loan.theAmountWillBeConvertedAt}
                </p>
              )}
            </div>

            <div className="space-y-2 mb-3">
              <label className="text-sm font-medium text-muted ml-1">
                {t.loan.amountTo} {verb}
              </label>

              <input
                value={amount}
                onChange={(event) => handleAmountChange(event.target.value)}
                placeholder={fillText(t.loan.enterTheAmountTo, verb)}
                disabled={!currentSchedule || isAllowAndRecalculateSchedule}
                className="w-full p-3 rounded-lg bg-surface text-ink border border-line outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted disabled:opacity-70 disabled:cursor-not-allowed font-medium"
              />

              {currentSchedule && (
                <p className="text-sm font-medium text-muted ml-1">
                  {/* Không làm tròn: phải khớp với số trong ô nhập. */}
                  {t.loan.maximum} {formatNumberForInput(maxPayableAmount, currency)}{" "}
                  {currency}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!currentSchedule}
                  onClick={() => fillAmount(currentScheduleUnpaidAmount)}
                  className="py-2 rounded-xl bg-subtle hover:bg-subtle text-muted font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {lending ? t.loan.collect3 : t.loan.pay2} {t.loan.thisTime}
                </button>

                {isAllowWithoutRecalculation ? (
                  <button
                    type="button"
                    disabled={!currentSchedule || totalUnpaidAmount <= 0}
                    onClick={() => fillAmount(totalUnpaidAmount)}
                    className="py-2 rounded-xl bg-subtle hover:bg-subtle text-muted font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {lending ? t.loan.collect3 : t.loan.pay2} {t.loan.inFull}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="py-2 rounded-xl bg-subtle text-muted font-semibold text-xs disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    {t.loan.noPrepayment2}
                  </button>
                )}
              </div>

              {isAllowWithoutRecalculation &&
                nextThreePeriodsAmount > currentScheduleUnpaidAmount &&
                nextThreePeriodsAmount < totalUnpaidAmount && (
                  <button
                    type="button"
                    onClick={() => fillAmount(nextThreePeriodsAmount)}
                    className="w-full py-2 rounded-xl bg-surface hover:bg-subtle text-muted font-semibold text-xs transition-all"
                  >
                    {lending ? t.loan.collect3 : t.loan.pay2} {t.loan.theNext3Instalments}
                  </button>
                )}
            </div>

            {amountError && (
              <p className="mt-2 text-sm font-medium text-danger">
                {amountError}
              </p>
            )}

            {rawAmount > 0 && !amountError && (
              <div
                className="mt-3 rounded-lg bg-subtle border border-line p-3 text-sm"
              >
                <p className="text-muted font-normal">
                  {t.loan.leftTo} {verb} {t.loan.afterThis}
                </p>

                <p className="font-semibold text-muted">
                  {formatMoney(remainingAfterPayment, currency)}
                </p>
              </div>
            )}

            {isAllowWithoutRecalculation && repaymentPreview.length > 0 && (
              <div
                className="mt-3 rounded-lg bg-surface border border-line p-3"
              >
                <p className="text-sm font-medium text-muted mb-2">
                  {t.loan.expectedAllocation}
                </p>

                <div className="space-y-2">
                  {repaymentPreview.map((item) => (
                    <div
                      key={item.scheduleId}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-ink">
                          {t.loan.instalment} {item.period}
                        </p>

                        <p className="font-normal text-muted">
                          {t.loan.due3} {formatDate(item.dueDate)}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-semibold text-primary">
                          {formatMoney(item.appliedAmount, currency)}
                        </p>

                        <p className="font-normal text-muted">
                          {item.isFullyPaid
                            ? t.loan.paidInFull
                            : fillText(t.loan.left, formatMoney(
                                item.remainingAfterPayment,
                                currency,
                              ))}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-2 text-sm font-medium text-muted">
                  {t.loan.theScheduleIsNotRecalculatedInstalments}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                type="button"
                onClick={() => setShowSchedule(true)}
                disabled={schedules.length === 0}
                className="py-3 rounded-lg bg-subtle hover:bg-subtle text-muted font-semibold text-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all"
              >
                <Eye size={16} />
                {t.loan.viewSchedule2}
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="py-3 rounded-lg bg-primary hover:bg-primary-strong text-on-primary font-semibold text-xs transition-all disabled:opacity-50"
              >
                {loading ? t.loan.processing : t.loan.confirm}
              </button>
            </div>
          </div>
        </div>
      </div>
      </ModalPortal>

      <RepaymentModal
        isOpen={showSchedule}
        onClose={() => setShowSchedule(false)}
        schedules={schedules}
        currency={currency}
      />
    </>
  );
}
