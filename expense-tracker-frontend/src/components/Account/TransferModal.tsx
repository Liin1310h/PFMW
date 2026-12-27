import { getT } from "../../utils/i18n";
import { useEffect, useMemo, useState } from "react";
import type { Account } from "../../types/account";
import { transferBetweenAccounts } from "../../services/transactionsService";
import { useSettings } from "../../context/SettingsContext";
import { getExchangeRate } from "../../services/currencyService";
import {
  formatInputByCurrency,
  parseInputToNumber,
} from "../../utils/currencyFormatter";
import { ArrowRight, Banknote, Landmark, X } from "lucide-react";
import SearchableSelect from "../Base/SearchableSelect";
import AddAccountModal from "./AddAccountModal";
import toast from "react-hot-toast";
import { useTranslation } from "../../hook/useTranslation";
import { formatMoney } from "../../utils/formatMoney";
import { getErrorMessage } from "../../utils/getErrorMessage";
import ModalPortal from "../Base/ModalPortal";

export default function TransferModal({
  isOpen,
  onClose,
  accounts,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  onSuccess: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const [fromAccountId, setFromAccountId] = useState<number | null>(null);
  const [toAccountId, setToAccountId] = useState<number | null>(null);
  const [amount, setAmount] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [rate, setRate] = useState<number>(0);
  const [rateError, setRateError] = useState("");
  const [rateLoading, setRateLoading] = useState<boolean>(false);

  const { language } = useSettings();

  const [searchFromAccTerm, setSearchFromAccTerm] = useState<string>("");
  const [isFromAccFocused, setIsFromAccFocused] = useState<boolean>(false);
  const [isFromAccDropdownOpen, setIsFromAccDropdownOpen] =
    useState<boolean>(false);
  const [showAddFromAccount, setShowAddFromAccount] = useState<boolean>(false);

  const [searchToAccTerm, setSearchToAccTerm] = useState<string>("");
  const [isToAccFocused, setIsToAccFocused] = useState<boolean>(false);
  const [isToAccDropdownOpen, setIsToAccDropdownOpen] =
    useState<boolean>(false);
  const [showAddToAccount, setShowAddToAccount] = useState<boolean>(false);

  const [error, setError] = useState<string>("");

  const fromAccount = useMemo(
    () => accounts.find((acc) => acc.id === fromAccountId),
    [fromAccountId, accounts],
  );

  const toAccount = useMemo(
    () => accounts.find((acc) => acc.id === toAccountId),
    [toAccountId, accounts],
  );
  useEffect(() => {
    if (!isOpen) return;

    setFromAccountId(null);
    setToAccountId(null);
    setAmount("");
    setNote("");

    setRate(0);
    setRateError("");
    setError("");

    setSearchFromAccTerm("");
    setSearchToAccTerm("");

    setIsFromAccFocused(false);
    setIsToAccFocused(false);
    setIsFromAccDropdownOpen(false);
    setIsToAccDropdownOpen(false);
  }, [isOpen]);

  useEffect(() => {
    let cancelled = false;

    setRate(0);
    setRateError("");

    if (!fromAccount || !toAccount) {
      setRateLoading(false);
      return;
    }

    if (fromAccount.currency === toAccount.currency) {
      setRate(1);
      setRateLoading(false);
      return;
    }

    const fetchRate = async () => {
      setRateLoading(true);

      try {
        const response = await getExchangeRate(
          fromAccount.currency,
          toAccount.currency,
        );

        const nextRate = Number(response.result);

        if (!Number.isFinite(nextRate) || nextRate <= 0) {
          throw new Error(getT().account.theExchangeRateReturnedIsNot);
        }

        if (!cancelled) {
          setRate(nextRate);
        }
      } catch (error) {
        console.error("Lỗi lấy tỷ giá:", error);

        if (!cancelled) {
          setRate(0);
          setRateError(getT().account.couldNotGetTheExchangeRate);
        }
      } finally {
        if (!cancelled) {
          setRateLoading(false);
        }
      }
    };

    void fetchRate();

    return () => {
      cancelled = true;
    };
  }, [fromAccount, toAccount]);

  const rawAmount = useMemo(() => {
    if (!amount.trim()) return 0;

    const parsed = parseInputToNumber(amount, fromAccount?.currency || "VND");

    return Number.isFinite(parsed) ? parsed : 0;
  }, [amount, fromAccount?.currency]);

  const convertedAmount = useMemo<number | null>(() => {
    if (!fromAccount || !toAccount || rawAmount <= 0) {
      return null;
    }

    if (fromAccount.currency === toAccount.currency) {
      return rawAmount;
    }

    if (!Number.isFinite(rate) || rate <= 0) {
      return null;
    }

    return rawAmount * rate;
  }, [fromAccount, toAccount, rawAmount, rate]);

  const fromAfter = fromAccount ? fromAccount.balance - rawAmount : 0;

  const toAfter =
    toAccount && convertedAmount !== null
      ? toAccount.balance + convertedAmount
      : (toAccount?.balance ?? 0);

  const validate = (): boolean => {
    if (!fromAccount || !toAccount) {
      toast.error(t.transfer.selectBothAccounts);
      return false;
    }

    if (fromAccount.id === toAccount.id) {
      toast.error(t.transfer.cannotTransferToSameAccount);
      return false;
    }

    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      toast.error(t.transfer.amountMustBeGreaterThanZero);
      return false;
    }

    if (rawAmount > fromAccount.balance) {
      toast.error(t.transfer.insufficientBalance);
      return false;
    }

    if (
      fromAccount.currency !== toAccount.currency &&
      (rateLoading || rate <= 0)
    ) {
      toast.error(t.account.theExchangeRateIsNotAvailable);
      return false;
    }

    return true;
  };

  useEffect(() => {
    if (!error) return;

    const timer = setTimeout(() => {
      setError("");
    }, 3000);

    return () => clearTimeout(timer);
  }, [error]);

  const sourceAccounts = useMemo(
    () => accounts.filter((account) => account.id !== toAccountId),
    [accounts, toAccountId],
  );

  const destinationAccounts = useMemo(
    () => accounts.filter((account) => account.id !== fromAccountId),
    [accounts, fromAccountId],
  );

  const handleSubmit = async () => {
    if (!validate()) return;

    setLoading(true);

    try {
      await transferBetweenAccounts({
        fromAccountId: fromAccount!.id,
        toAccountId: toAccount!.id,
        amount: rawAmount,

        // Backend phải tự lấy tỷ giá và tính ConvertedAmount.
        note: note.trim() || null,

        transactionDate: new Date().toISOString(),
      });

      toast.success(t.transfer.transferSuccessful);

      await onSuccess();
      resetForm();
      onClose();
    } catch (error) {
      console.error("Transfer account error:", error);

      toast.error(getErrorMessage(error, t.account.couldNotCompleteTheTransfer));
    } finally {
      setLoading(false);
    }
  };

  const handleAddFromAccountSuccess = async (newAccount?: Account) => {
    await onSuccess();

    if (newAccount?.id) {
      setFromAccountId(newAccount.id);
      setSearchFromAccTerm(newAccount.name);
    }

    setShowAddFromAccount(false);
  };

  const handleAddToAccountSuccess = async (newAccount?: Account) => {
    await onSuccess();

    if (newAccount?.id) {
      setToAccountId(newAccount.id);
      setSearchToAccTerm(newAccount.name);
    }

    setShowAddToAccount(false);
  };

  const resetForm = () => {
    setFromAccountId(null);
    setToAccountId(null);
    setAmount("");
    setNote("");

    setRate(0);
    setRateError("");
    setError("");

    setSearchFromAccTerm("");
    setSearchToAccTerm("");

    setIsFromAccFocused(false);
    setIsToAccFocused(false);
    setIsFromAccDropdownOpen(false);
    setIsToAccDropdownOpen(false);
  };

  const handleClose = () => {
    if (loading) return;

    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <ModalPortal onClose={handleClose}>
      <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
        {/* BACKDROP */}
        <div
          className="absolute inset-0 bg-scrim"
          onClick={handleClose}
        />

        {/* MODAL */}
        <div
          className="relative flex flex-col w-full max-w-[760px] max-h-[92vh] overflow-hidden bg-surface border border-line shadow-overlay rounded-xl duration-200"
        >

          {/* HEADER */}
          <div className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-line">
            <div>

              <h2 className="text-xl font-semibold text-ink">
                {t.transfer.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center"
            >
              <X size={20} />
            </button>
          </div>

          {/* BODY */}
          <div className="relative z-10 flex-1 overflow-y-auto p-6 custom-scrollbar">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start min-w-0">
              {/* LEFT */}
              <div className="space-y-3 min-w-0">
                <label className="text-sm font-medium flex items-center gap-2 ml-2 text-muted">
                  <Landmark size={12} className="text-primary" />
                  {t.transfer.sourceAccount}
                </label>

                <SearchableSelect
                  items={sourceAccounts}
                  value={fromAccount || null}
                  placeholder={t.common.select}
                  onChange={(acc) => {
                    setFromAccountId(acc.id);
                    setAmount("");
                    setError("");
                  }}
                  getLabel={(acc) => acc.name}
                  getKey={(acc) => acc.id}
                  searchValue={searchFromAccTerm}
                  setSearchValue={setSearchFromAccTerm}
                  isFocused={isFromAccFocused}
                  setIsFocused={setIsFromAccFocused}
                  isOpen={isFromAccDropdownOpen}
                  setIsOpen={setIsFromAccDropdownOpen}
                  onAdd={() => setShowAddFromAccount(true)}
                  renderIcon={(acc) =>
                    acc?.type === "Bank" ? (
                      acc.logo ? (
                        <img
                          src={acc.logo}
                          alt={acc.name}
                          className="w-5 h-auto object-contain"
                        />
                      ) : (
                        <Landmark size={20} className="text-muted" />
                      )
                    ) : (
                      <Banknote size={20} className="text-muted" />
                    )
                  }
                  renderItem={(acc, selected) => (
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          acc.type === "Bank"
                            ? "bg-primary-soft"
                            : "bg-primary-soft"
                        }`}
                      >
                        {acc.type === "Bank" ? (
                          acc.logo ? (
                            <img
                              src={acc.logo}
                              alt={acc.name}
                              className="w-5 h-auto object-contain"
                            />
                          ) : (
                            <Landmark size={16} className="text-muted" />
                          )
                        ) : (
                          <Banknote size={16} className="text-muted" />
                        )}
                      </div>

                      <div className="flex flex-col items-start min-w-0">
                        <span className="text-sm font-semibold truncate w-full text-ink">
                          {acc.name}
                        </span>

                        <span className="text-sm font-medium text-muted truncate w-full">
                          {formatMoney(acc.balance ?? 0, acc.currency)}
                        </span>
                      </div>

                      {selected && (
                        <div className="ml-auto w-2 h-2 bg-primary rounded-full" />
                      )}
                    </div>
                  )}
                />

                {fromAccount && (
                  <div className="p-3 bg-surface rounded-xl text-xs space-y-1 border border-line">
                    <div className="flex justify-between text-muted">
                      <span>{t.transfer.currentBalance}</span>
                      <span className="font-semibold text-ink">
                        {formatMoney(
                          fromAccount.balance,
                          fromAccount.currency,
                          language,
                        )}
                      </span>
                    </div>

                    {rawAmount > 0 && (
                      <div className="flex justify-between text-primary font-semibold">
                        <span>{t.transfer.afterTransfer}</span>
                        <span>
                          {formatMoney(
                            fromAfter,
                            fromAccount.currency,
                            language,
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* CENTER */}
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="h-4 w-4 rounded-full flex items-center justify-center text-ink">
                  <ArrowRight size={20} />
                </div>

                <input
                  type="text"
                  value={amount}
                  onChange={(event) => {
                    const nextFormattedValue = formatInputByCurrency(
                      event.target.value,
                      fromAccount?.currency || "VND",
                    );

                    setAmount(nextFormattedValue);
                    setError("");

                    const nextRawAmount = parseInputToNumber(
                      nextFormattedValue || "0",
                      fromAccount?.currency || "VND",
                    );

                    if (fromAccount && nextRawAmount > fromAccount.balance) {
                      setError(t.transfer.insufficientBalance);
                    }
                  }}
                  className="w-full h-14 text-center text-sm font-semibold p-3 bg-surface text-ink border border-line rounded-lg outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted"
                  placeholder={t.transfer.amountPlaceholder}
                />

                {error && (
                  <div className="text-danger text-sm font-medium text-center">
                    {error}
                  </div>
                )}

                {!error &&
                  fromAccount &&
                  toAccount &&
                  rawAmount > 0 &&
                  convertedAmount !== null && (
                    <div className="mt-2 text-xs text-center bg-subtle p-3 rounded-lg border border-line text-muted">
                      {formatMoney(rawAmount, fromAccount.currency)} →{" "}
                      <b className="text-muted">
                        {formatMoney(convertedAmount, toAccount.currency)}
                      </b>
                      {fromAccount.currency !== toAccount.currency && (
                        <div className="mt-1 text-sm font-medium text-muted">
                          1 {fromAccount.currency} ={" "}
                          {rate.toLocaleString("vi-VN", {
                            maximumFractionDigits: 6,
                          })}{" "}
                          {toAccount.currency}
                        </div>
                      )}
                    </div>
                  )}

                {rateError && fromAccount && toAccount && (
                  <p className="mt-2 text-center text-sm font-medium text-primary">
                    {rateError}
                  </p>
                )}
              </div>

              {/* RIGHT */}
              <div className="space-y-3 min-w-0">
                <label className="text-sm font-medium flex items-center gap-2 ml-2 text-muted">
                  <Landmark size={12} className="text-primary" />
                  {t.transfer.destinationAccount}
                </label>

                <SearchableSelect
                  items={destinationAccounts}
                  value={toAccount || null}
                  placeholder={t.common.select}
                  onChange={(account) => {
                    setToAccountId(account.id);
                    setError("");
                  }}
                  getLabel={(acc) => acc.name}
                  getKey={(acc) => acc.id}
                  searchValue={searchToAccTerm}
                  setSearchValue={setSearchToAccTerm}
                  isFocused={isToAccFocused}
                  setIsFocused={setIsToAccFocused}
                  isOpen={isToAccDropdownOpen}
                  setIsOpen={setIsToAccDropdownOpen}
                  onAdd={() => setShowAddToAccount(true)}
                  renderIcon={(acc) =>
                    acc?.type === "Bank" ? (
                      acc.logo ? (
                        <img
                          src={acc.logo}
                          alt={acc.name}
                          className="w-5 h-auto object-contain"
                        />
                      ) : (
                        <Landmark size={20} className="text-muted" />
                      )
                    ) : (
                      <Banknote size={20} className="text-muted" />
                    )
                  }
                  renderItem={(acc, selected) => (
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          acc.type === "Bank"
                            ? "bg-primary-soft"
                            : "bg-primary-soft"
                        }`}
                      >
                        {acc.type === "Bank" ? (
                          acc.logo ? (
                            <img
                              src={acc.logo}
                              alt={acc.name}
                              className="w-5 h-auto object-contain"
                            />
                          ) : (
                            <Landmark size={16} className="text-muted" />
                          )
                        ) : (
                          <Banknote size={16} className="text-muted" />
                        )}
                      </div>

                      <div className="flex flex-col items-start min-w-0">
                        <span className="text-sm font-semibold truncate w-full text-ink">
                          {acc.name}
                        </span>

                        <span className="text-sm font-medium text-muted truncate w-full">
                          {formatMoney(acc.balance ?? 0, acc.currency)}
                        </span>
                      </div>

                      {selected && (
                        <div className="ml-auto w-2 h-2 bg-primary rounded-full" />
                      )}
                    </div>
                  )}
                />

                {toAccount && (
                  <div className="p-3 bg-surface rounded-xl text-xs space-y-1 border border-line">
                    <div className="flex justify-between text-muted">
                      <span>{t.transfer.currentBalance}</span>
                      <span className="font-semibold text-ink">
                        {formatMoney(toAccount.balance, toAccount.currency)}
                      </span>
                    </div>

                    {convertedAmount !== null && (
                      <div className="flex justify-between text-muted font-semibold">
                        <span>{t.transfer.afterReceive}</span>

                        <span>{formatMoney(toAfter, toAccount.currency)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* NOTE */}
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.common.note}
              className="mt-5 w-full bg-surface text-ink border border-line p-4 rounded-lg text-sm font-medium outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted"
            />
          </div>

          {/* ACTION */}
          <div className="relative z-10 flex gap-3 p-5 border-t border-line bg-subtle">
            <button
              onClick={onClose}
              className="flex-1 py-4 bg-subtle hover:bg-subtle text-muted rounded-lg font-semibold text-xs transition-all"
            >
              {t.account.cancel}
            </button>

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1 py-4 bg-primary hover:bg-primary-strong disabled:opacity-60 disabled:cursor-not-allowed text-on-primary rounded-lg font-semibold text-xs transition-all"
            >
              {loading ? t.transfer.processing : t.transfer.confirm}
            </button>
          </div>
        </div>
      </div>
      <AddAccountModal
        isOpen={showAddFromAccount}
        onClose={() => setShowAddFromAccount(false)}
        onSuccess={handleAddFromAccountSuccess}
        initialData={null}
      />

      <AddAccountModal
        isOpen={showAddToAccount}
        onClose={() => setShowAddToAccount(false)}
        onSuccess={handleAddToAccountSuccess}
        initialData={null}
      />
    </ModalPortal>
  );
}
