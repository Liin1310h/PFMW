import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import { useState, useEffect, useMemo } from "react";
import ModalPortal from "../Base/ModalPortal";
import { X, CreditCard, Banknote, ChevronRight, Wallet } from "lucide-react";
import {
  type Bank,
  type CreateAccountRequest,
  type UpdateAccountRequest,
  createAccount,
  updateAccount,
  getBanks,
} from "../../services/accountsService";
import { useSettings } from "../../context/SettingsContext";
import {
  parseInputToNumber,
  formatInputByCurrency,
  formatNumberForInput,
} from "../../utils/currencyFormatter";
import CurrencyConvertModal from "../Currency/CurrencyConvertModal";
import ConfirmModal from "../Base/Modal";
import toast from "react-hot-toast";
import { CURRENCIES } from "../../constants/currencies";
import type { Account } from "../../types/account";
import { getErrorMessage } from "../../utils/getErrorMessage";

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (account?: Account) => void | Promise<void>;
  initialData?: Account | null;
}

export default function AddAccountModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
}: AddAccountModalProps) {
  const { t } = useTranslation();
  const { currency: defaultCurrency } = useSettings();

  const [banks, setBanks] = useState<Bank[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showBankList, setShowBankList] = useState(false);
  const [selectedBank, setSelectedBank] = useState<Bank | null>(null);

  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [type, setType] = useState<"Cash" | "Bank">("Cash");
  const [color, setColor] = useState("#56488F");
  const [logo, setLogo] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currency, setCurrency] = useState(defaultCurrency || "VND");

  const [showConfirm, setShowConfirm] = useState(false);
  const [showConvert, setShowConvert] = useState(false);

  const [pendingCurrency, setPendingCurrency] = useState("");
  const [sourceCurrency, setSourceCurrency] = useState("");

  useEffect(() => {
    if (!isOpen) return;

    if (initialData) {
      const currentCurrency = initialData.currency || defaultCurrency || "VND";

      setName(initialData.name || "");
      setBalance(
        formatNumberForInput(
          initialData.balance ?? 0,
          currentCurrency,
        ),
      );
      setType((initialData.type as "Cash" | "Bank") || "Cash");
      setColor(initialData.color || "#56488F");
      setCurrency(currentCurrency);
      setLogo(initialData.logo || "");
      setSearchTerm(initialData.name || "");
    } else {
      setName("");
      setBalance("");
      setType("Cash");
      setColor("#56488F");
      setCurrency(defaultCurrency || "VND");
      setLogo("");
      setSearchTerm("");
    }

    setSelectedBank(null);
    setShowBankList(false);
    setShowConfirm(false);
    setShowConvert(false);
    setPendingCurrency("");
    setSourceCurrency("");
  }, [initialData, isOpen, defaultCurrency]);

  useEffect(() => {
    const fetchBanks = async () => {
      if (type !== "Bank") return;
      if (banks.length > 0) return;

      try {
        const data = await getBanks();
        setBanks(data || []);
      } catch (error) {
        console.error("Load banks error:", error);
        toast.error(getT().account.couldNotLoadTheListOf);
      }
    };

    fetchBanks();
  }, [type, banks.length]);

  const filteredBanks = useMemo(() => {
    return banks.filter(
      (bank) =>
        bank.shortName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        bank.name.toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [banks, searchTerm]);

  const handleSelectBank = (bank: Bank) => {
    setSelectedBank(bank);
    setName(bank.shortName);
    setLogo(bank.logo);
    setSearchTerm(bank.shortName);
    setShowBankList(false);
  };

  const handleTypeChange = (nextType: "Cash" | "Bank") => {
    if (nextType === type) {
      return;
    }

    setType(nextType);
    setShowBankList(false);
    setSelectedBank(null);

    if (nextType === "Cash") {
      setColor("#56488F");
      setLogo("");

      if (!initialData) {
        setName("");
        setSearchTerm("");
      }

      return;
    }

    setColor("#56488F");

    if (!initialData) {
      setName("");
      setLogo("");
      setSearchTerm("");
    }
  };

  const handleBalanceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isEditing) return;
    setBalance(formatInputByCurrency(e.target.value, currency));
  };

  const isEditing = Boolean(initialData);
  const handleChangeCurrency = (newCurrency: string) => {
    if (isEditing) {
      toast.error(t.account.youCannotChangeTheCurrencyOf);
      return;
    }

    if (newCurrency === currency) {
      return;
    }

    setSourceCurrency(currency);
    setPendingCurrency(newCurrency);
    setShowConfirm(true);
  };

  const handleSubmit = async () => {
    const normalizedName = name.trim();

    if (!normalizedName) {
      toast.error(
        type === "Bank"
          ? t.account.chooseABank
          : t.account.enterAnAccountName,
      );
      return;
    }

    if (normalizedName.length > 100) {
      toast.error(t.account.theAccountNameCannotBeLonger);
      return;
    }

    if (type === "Bank" && !initialData && !selectedBank) {
      toast.error(t.account.chooseABankFromTheList);
      return;
    }

    let rawBalance = 0;

    if (!isEditing) {
      rawBalance = balance.trim() ? parseInputToNumber(balance, currency) : 0;

      if (!Number.isFinite(rawBalance) || rawBalance < 0) {
        toast.error(t.account.theOpeningBalanceIsNotValid);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      let savedAccount: Account;

      if (initialData) {
        const updatePayload: UpdateAccountRequest = {
          name: normalizedName,
          type,
          color,
          logo: type === "Bank" ? logo || null : null,
          ...(selectedBank
            ? {
                bankCode: selectedBank.code,
                bankName: selectedBank.name,
              }
            : {}),
          ...(type === "Cash"
            ? {
                bankCode: null,
                bankName: null,
              }
            : {}),
        };

        savedAccount = await updateAccount(initialData.id, updatePayload);
      } else {
        const createPayload: CreateAccountRequest = {
          name: normalizedName,
          balance: rawBalance,
          type,
          color,
          currency: currency.trim().toUpperCase(),
          logo: type === "Bank" ? logo || null : null,
          bankCode: type === "Bank" ? (selectedBank?.code ?? null) : null,
          bankName: type === "Bank" ? (selectedBank?.name ?? null) : null,
        };

        savedAccount = await createAccount(createPayload);
      }

      toast.success(
        isEditing ? t.account.accountUpdated : t.account.accountAdded,
      );

      await onSuccess(savedAccount);
      handleClose();
    } catch (error) {
      console.error("Save account error:", error);
      toast.error(getErrorMessage(error, t.account.couldNotSaveTheAccount));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertDone = (newAmount: number) => {
    if (!pendingCurrency) return;
    setCurrency(pendingCurrency);
    setBalance(formatNumberForInput(newAmount, pendingCurrency));
    setShowConvert(false);
    setSourceCurrency("");
    setPendingCurrency("");
  };

  const handleConvertClose = () => {
    setShowConvert(false);
    setSourceCurrency("");
    setPendingCurrency("");
  };

  const handleSkipConvert = () => {
    if (!pendingCurrency) {
      setShowConfirm(false);
      return;
    }

    const safeSourceCurrency = sourceCurrency || currency;
    const currentAmount = parseInputToNumber(
      balance || "0",
      safeSourceCurrency,
    );

    setCurrency(pendingCurrency);
    setBalance(formatNumberForInput(currentAmount, pendingCurrency));
    setShowConfirm(false);
    setSourceCurrency("");
    setPendingCurrency("");
  };

  const handleConfirmConvert = () => {
    if (!sourceCurrency || !pendingCurrency) return;
    setShowConfirm(false);
    setShowConvert(true);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setShowBankList(false);
    setShowConfirm(false);
    setShowConvert(false);
    setPendingCurrency("");
    setSourceCurrency("");
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <ModalPortal onClose={handleClose}>
      <div className="absolute inset-0 z-[100] h-full flex items-center justify-center">
        <div
          className="absolute inset-0 bg-scrim h-full w-full"
          onClick={handleClose}
        />

        {/* Nội dung Modal */}
        <div
          className="relative w-full max-w-md max-h-[calc(100%-1.5rem)] flex flex-col overflow-hidden rounded-xl bg-surface border border-line shadow-overlay duration-200"
        >
          {/* Background decorations */}

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between border-b border-line px-5 py-4 shrink-0">
            <div className="flex items-center gap-3">
              <div
                className={`h-12 w-12 rounded-lg text-on-primary
                flex items-center justify-center 
                ${type === "Bank" ? "bg-primary" : "bg-primary"}`}
              >
                {type === "Bank" ? (
                  <CreditCard size={23} />
                ) : (
                  <Wallet size={23} />
                )}
              </div>

              <h2 className="text-lg font-semibold text-ink">
                {initialData ? t.account.editAccount2 : t.account.addAccount2}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          {/* Body */}
          <div className="relative z-10 overflow-y-auto p-5 space-y-5 custom-scrollbar">
            {/* Type */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleTypeChange("Cash")}
                className={`p-4 rounded-lg flex flex-col items-center gap-2 border transition-all  ${
                  type === "Cash"
                    ? "bg-primary border-line text-on-primary "
                    : "bg-subtle border-line text-muted hover:bg-subtle"
                }`}
              >
                <Banknote size={24} />
                <span className="text-sm font-medium">
                  {t.account.cash}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleTypeChange("Bank")}
                className={`p-4 rounded-lg flex flex-col items-center gap-2 border transition-all  ${
                  type === "Bank"
                    ? "bg-primary border-line text-on-primary "
                    : "bg-subtle border-line text-muted hover:bg-subtle"
                }`}
              >
                <CreditCard size={24} />
                <span className="text-sm font-medium">
                  {t.common.bank}
                </span>
              </button>
            </div>

            {/* Name / Bank */}
            <div
              className="relative rounded-xl bg-surface border border-line p-4"
            >
              <label className="ml-2 text-sm font-medium text-muted">
                {type === "Bank" ? t.account.chooseABank2 : t.account.accountName}
              </label>

              <div className="relative mt-1 flex items-center gap-2">
                {type === "Bank" && logo && !showBankList && (
                  <div className="ml-2 h-8 w-12 rounded-xl bg-surface border border-line p-1 flex items-center justify-center shrink-0">
                    <img
                      src={logo}
                      alt="bank-logo"
                      className="h-full w-full object-contain"
                    />
                  </div>
                )}

                <input
                  value={type === "Bank" && showBankList ? searchTerm : name}
                  onChange={(e) => {
                    if (type === "Bank") {
                      setSearchTerm(e.target.value);
                      setShowBankList(true);
                    } else {
                      setName(e.target.value);
                    }
                  }}
                  onFocus={() => {
                    if (type === "Bank") {
                      setSearchTerm(name);
                      setShowBankList(true);
                    }
                  }}
                  placeholder={
                    type === "Bank"
                      ? t.account.searchForABank
                      : t.account.examplePocketMoney
                  }
                  className="w-full bg-transparent p-2 font-medium outline-none text-ink placeholder:text-muted"
                />

                {type === "Bank" && showBankList && (
                  <div
                    className="absolute top-full left-0 right-0 z-[130] mt-3 max-h-60 overflow-y-auto bg-surface border border-line rounded-lg p-2 custom-scrollbar"
                  >
                    {filteredBanks.length > 0 ? (
                      filteredBanks.map((bank) => (
                        <button
                          type="button"
                          key={bank.id}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectBank(bank);
                          }}
                          className="w-full flex items-center gap-3 p-3 hover:bg-subtle rounded-xl cursor-pointer transition-colors text-left"
                        >
                          <div className="w-10 h-7 bg-surface rounded p-1 border border-line flex items-center justify-center shrink-0">
                            <img
                              src={bank.logo}
                              alt={bank.code}
                              className="w-full h-full object-contain"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-ink leading-none">
                              {bank.shortName}
                            </p>

                            <p className="text-xs text-muted truncate mt-1">
                              {bank.name}
                            </p>
                          </div>

                          <ChevronRight
                            size={14}
                            className="text-primary shrink-0"
                          />
                        </button>
                      ))
                    ) : (
                      <p className="text-center py-4 text-sm font-medium text-muted">
                        {t.account.noBankFound}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Balance */}
            <div
              className="rounded-xl bg-surface border border-line p-4"
            >
              <div className="flex justify-between items-center px-2">
                <label className="text-sm font-medium text-muted">
                  {isEditing ? t.dashboard.currentBalance : t.account.openingBalance}
                </label>

                <select
                  value={currency}
                  disabled={isEditing}
                  onChange={(e) => handleChangeCurrency(e.target.value)}
                  className="bg-subtle border border-line rounded-xl px-2 py-1 text-sm font-medium text-primary outline-none"
                >
                  {CURRENCIES.map((curr) => (
                    <option
                      key={curr.code}
                      value={curr.code}
                      className="bg-surface text-ink"
                    >
                      {curr.code} ({curr.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={balance}
                disabled={isEditing}
                onChange={handleBalanceChange}
                placeholder="0"
                className="w-full bg-transparent p-2 font-semibold outline-none text-muted text-2xl placeholder:text-muted"
              />
            </div>

            {/* Submit */}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`w-full rounded-xl py-5
              font-semibold text-xs  
              text-on-primary
              
              transition-all  mt-2
              ${
                isSubmitting
                  ? "bg-primary opacity-70 cursor-not-allowed"
                  : type === "Bank"
                    ? "bg-primary hover:bg-primary-strong"
                    : "bg-primary hover:bg-primary-strong"
              }`}
            >
              {isSubmitting
                ? t.common.processing
                : initialData
                  ? t.account.saveChanges
                  : t.account.addAccount2}
            </button>
          </div>
        </div>
      </div>
      </ModalPortal>

      <ConfirmModal
        isOpen={showConfirm}
        onClose={handleSkipConvert}
        onConfirm={handleConfirmConvert}
        title={t.account.changeTheCurrency}
        description={t.account.doYouWantToConvertThe}
        confirmText={t.account.yesConvert}
        cancelText={t.account.no}
        variant="primary"
        closeOnConfirm={false}
      />

      {showConvert && sourceCurrency && pendingCurrency && (
        <CurrencyConvertModal
          from={sourceCurrency}
          to={pendingCurrency}
          amount={parseInputToNumber(balance || "0", sourceCurrency)}
          onDone={handleConvertDone}
          onClose={handleConvertClose}
        />
      )}
    </>
  );
}
