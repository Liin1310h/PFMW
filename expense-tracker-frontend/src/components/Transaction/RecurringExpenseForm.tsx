import { useTranslation } from "../../hook/useTranslation";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Banknote,
  Bell,
  CalendarDays,
  ChevronDown,
  Info,
  Landmark,
  MessageSquare,
  Repeat2,
  Tag,
} from "lucide-react";

import SearchableSelect from "../Base/SearchableSelect";
import { FieldLabel, ToggleRow } from "./RecurringFormFields";
import VietnameseDateInput from "./VietnameseDateInput";
import { getTodayValue, recurrenceOptions } from "./recurrenceOptions";
import { DynamicIcon } from "../Base/DynamicIcon";
import AddAccountModal from "../Account/AddAccountModal";
import AddCategoryModal from "../Category/AddCategoryModal";

import type { Category } from "../../types/category";
import type { Account } from "../../types/account";
import { TransactionType } from "../../types/enum";

import { createCategory } from "../../services/categoriesService";

import {
  RecurringFrequency,
  type RecurringTransaction,
} from "../../types/recurringTransaction";

import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";

import { CURRENCIES } from "../../constants/currencies";
import { formatMoney } from "../../utils/formatMoney";

const CATEGORY_TYPE_EXPENSE = 1;

export type RecurringExpenseSubmitData = {
  name: string;
  amount: number;
  currency: string;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  accountId: number;
  userCategoryId: number;
  note: string | null;
  isActive: boolean;
  isReminderEnabled: boolean;
};

type Props = {
  formId?: string;

  categories: Category[];
  accounts: Account[];

  defaultCurrency: string;

  initialData?: RecurringTransaction | null;

  loading?: boolean;

  onMetaChange?: () => Promise<void>;

  onSubmittingChange?: (submitting: boolean) => void;

  onSubmit: (data: RecurringExpenseSubmitData) => Promise<void> | void;
};

const fieldInputClass = `
  w-full
  bg-surface 
  text-ink 
  border border-line 
  p-4 rounded-lg text-sm font-medium outline-none
  focus:ring-2 focus:ring-primary/30
  placeholder:text-muted
   transition-all
`;

export default function RecurringExpenseForm({
  formId,
  categories,
  accounts,
  defaultCurrency,
  initialData = null,
  loading = false,
  onMetaChange,
  onSubmittingChange,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  const today = getTodayValue();

  const safeAccounts = useMemo(
    () =>
      (Array.isArray(accounts) ? accounts : []).filter(
        (account) => !account.isArchived,
      ),
    [accounts],
  );

  const expenseCategories = useMemo(
    () =>
      (Array.isArray(categories) ? categories : []).filter(
        (category) =>
          category.type === CATEGORY_TYPE_EXPENSE && !category.isArchived,
      ),
    [categories],
  );

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");

  const [selectedCurrency, setSelectedCurrency] = useState(
    defaultCurrency || "VND",
  );

  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(
    null,
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );

  const [frequency, setFrequency] = useState<RecurringFrequency>(
    RecurringFrequency.Monthly,
  );

  const [interval, setInterval] = useState("1");

  const [startDate, setStartDate] = useState(today);

  const [hasEndDate, setHasEndDate] = useState(false);

  const [endDate, setEndDate] = useState(today);

  const [note, setNote] = useState("");

  const [isActive, setIsActive] = useState(true);

  const [isReminderEnabled, setIsReminderEnabled] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const [accountSearch, setAccountSearch] = useState("");

  const [accountFocused, setAccountFocused] = useState(false);

  const [accountOpen, setAccountOpen] = useState(false);

  const [categorySearch, setCategorySearch] = useState("");

  const [categoryFocused, setCategoryFocused] = useState(false);

  const [categoryOpen, setCategoryOpen] = useState(false);

  const [frequencySearch, setFrequencySearch] = useState("");

  const [frequencyFocused, setFrequencyFocused] = useState(false);

  const [frequencyOpen, setFrequencyOpen] = useState(false);

  const [showAddAccount, setShowAddAccount] = useState(false);

  const [showAddCategory, setShowAddCategory] = useState(false);

  const disabled = loading || submitting;

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);

      setAmount(
        formatNumberForInput(initialData.amount, initialData.currency),
      );

      setSelectedCurrency(initialData.currency);

      setSelectedAccountId(initialData.accountId);

      setSelectedCategoryId(initialData.userCategoryId);

      setFrequency(initialData.frequency);

      setInterval(String(initialData.interval));

      setStartDate(initialData.startDate);

      setHasEndDate(Boolean(initialData.endDate));

      setEndDate(initialData.endDate ?? initialData.startDate);

      setNote(initialData.note ?? "");

      setIsActive(initialData.isActive);

      setIsReminderEnabled(initialData.isReminderEnabled);

      setAccountSearch(initialData.accountName);

      setCategorySearch(initialData.categoryName);

      return;
    }

    const nextCurrency = defaultCurrency || "VND";

    setName("");
    setAmount("");
    setSelectedCurrency(nextCurrency);
    setSelectedAccountId(null);
    setSelectedCategoryId(null);

    setFrequency(RecurringFrequency.Monthly);

    setInterval("1");
    setStartDate(today);
    setHasEndDate(false);
    setEndDate(today);
    setNote("");
    setIsActive(true);
    setIsReminderEnabled(true);
    setAccountSearch("");
    setCategorySearch("");
    setFrequencySearch("");
  }, [initialData, defaultCurrency, today]);

  const selectedAccount = useMemo(
    () =>
      safeAccounts.find((account) => account.id === selectedAccountId) ?? null,
    [safeAccounts, selectedAccountId],
  );

  const selectedCategory = useMemo(
    () =>
      expenseCategories.find(
        (category) => category.id === selectedCategoryId,
      ) ?? null,
    [expenseCategories, selectedCategoryId],
  );

  const selectedFrequency = useMemo(
    () =>
      recurrenceOptions.find((option) => option.value === frequency) ??
      recurrenceOptions[2],
    [frequency],
  );

  const handleAddAccountSuccess = async (newAccount?: Account) => {
    await onMetaChange?.();

    if (newAccount?.id) {
      setSelectedAccountId(newAccount.id);

      setAccountSearch(newAccount.name);

      setSelectedCurrency(newAccount.currency);

      setAmount("");
    }

    setShowAddAccount(false);
  };

  const handleAddCategorySuccess = async (newCategory?: Category) => {
    await onMetaChange?.();

    if (newCategory?.id && newCategory.type === TransactionType.Expense) {
      setSelectedCategoryId(newCategory.id);

      setCategorySearch(newCategory.name);
    }

    setShowAddCategory(false);
  };

  const validateForm = () => {
    const rawAmount = parseInputToNumber(amount, selectedCurrency);

    const numericInterval = Number(interval);

    if (!name.trim()) {
      toast.error(t.recurring.enterANameForTheRecurring);

      return null;
    }

    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      toast.error(t.common.theAmountMustBeGreaterThan);

      return null;
    }

    if (!selectedAccountId) {
      toast.error(t.common.chooseAnAccount2);

      return null;
    }

    if (!selectedCategoryId) {
      toast.error(t.recurring.chooseAnExpenseCategory);

      return null;
    }

    if (
      !Number.isInteger(numericInterval) ||
      numericInterval < 1 ||
      numericInterval > 365
    ) {
      toast.error(t.recurring.theIntervalMustBeAWhole);

      return null;
    }

    if (!startDate) {
      toast.error(t.common.theStartDateIsNotValid);

      return null;
    }

    if (hasEndDate && endDate < startDate) {
      toast.error(t.recurring.theEndDateCannotBeBefore);

      return null;
    }

    return {
      rawAmount,
      numericInterval,
    };
  };

  const handleSave = async () => {
    const validated = validateForm();

    if (!validated) return;

    setSubmitting(true);
    onSubmittingChange?.(true);

    try {
      await onSubmit({
        name: name.trim(),
        amount: validated.rawAmount,
        currency: selectedCurrency.trim().toUpperCase(),
        frequency,
        interval: validated.numericInterval,
        startDate,
        endDate: hasEndDate ? endDate : null,
        accountId: selectedAccountId!,
        userCategoryId: selectedCategoryId!,
        note: note.trim() || null,
        isActive,
        isReminderEnabled,
      });
    } finally {
      setSubmitting(false);
      onSubmittingChange?.(false);
    }
  };

  return (
    <>
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
        className="mx-auto mb-4 max-w-4xl rounded-lg duration-500"
      >
        <div
          className="group relative mb-5 overflow-hidden rounded-xl border border-line bg-surface p-2"
        >


          <div className="relative z-10 flex items-center justify-center gap-3 py-3">
            <input
              type="text"
              value={amount}
              onChange={(event) => {
                setAmount(
                  formatInputByCurrency(event.target.value, selectedCurrency),
                );
              }}
              placeholder="0"
              inputMode="decimal"
              className="w-full max-w-[500px] bg-transparent text-center text-4xl font-semibold text-ink outline-none placeholder:text-muted transition-all sm:text-5xl"
              autoFocus={!initialData}
              disabled={disabled}
            />

            <div className="group/curr relative shrink-0">
              <select
                value={selectedCurrency}
                onChange={(event) => {
                  const nextCurrency = event.target.value;

                  const rawValue = parseInputToNumber(amount, selectedCurrency);

                  setSelectedCurrency(nextCurrency);

                  setAmount(
                    formatNumberForInput(rawValue, nextCurrency),
                  );
                }}
                className="appearance-none rounded-lg border border-line bg-subtle py-2.5 pl-3 pr-8 text-sm font-semibold text-primary outline-none transition-all hover:bg-subtle"
                disabled={disabled}
              >
                {CURRENCIES.map((currencyOption) => (
                  <option
                    key={currencyOption.code}
                    value={currencyOption.code}
                    className="bg-surface text-ink"
                  >
                    {currencyOption.code} ({currencyOption.symbol})
                  </option>
                ))}
              </select>

              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-primary transition-transform group-hover/curr:-translate-y-[40%]"
              />
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <FieldLabel icon={<Repeat2 size={12} />} label={t.recurring.paymentName} />

          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t.recurring.exampleRentInternetNetflix}
            className={fieldInputClass}
            maxLength={100}
            disabled={disabled}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel icon={<Landmark size={12} />} label={t.quick.account} />

              <SearchableSelect
                items={safeAccounts}
                value={selectedAccount}
                placeholder={t.common.chooseAnAccount}
                onChange={(account) => {
                  setSelectedAccountId(account.id);

                  setSelectedCurrency(account.currency);

                  setAmount("");
                }}
                getLabel={(account) => account.name}
                getKey={(account) => account.id}
                searchValue={accountSearch}
                setSearchValue={setAccountSearch}
                isFocused={accountFocused}
                setIsFocused={setAccountFocused}
                isOpen={accountOpen}
                setIsOpen={setAccountOpen}
                onAdd={() => setShowAddAccount(true)}
                renderIcon={(account) =>
                  account?.type === "Bank" ? (
                    account.logo ? (
                      <img
                        src={account.logo}
                        alt={account.name}
                        className="h-auto w-5 object-contain"
                      />
                    ) : (
                      <Landmark size={20} className="text-muted" />
                    )
                  ) : (
                    <Banknote size={20} className="text-muted" />
                  )
                }
                renderItem={(account, selected) => (
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                        account.type === "Bank"
                          ? "bg-primary-soft"
                          : "bg-primary-soft"
                      }`}
                    >
                      {account.type === "Bank" ? (
                        account.logo ? (
                          <img
                            src={account.logo}
                            alt={account.name}
                            className="h-auto w-5 object-contain"
                          />
                        ) : (
                          <Landmark size={16} className="text-muted" />
                        )
                      ) : (
                        <Banknote size={16} className="text-muted" />
                      )}
                    </div>

                    <div className="flex flex-col items-start">
                      <span className="text-sm font-semibold">{account.name}</span>

                      <span className="text-sm font-medium">
                        {formatMoney(account.balance, account.currency)}
                      </span>
                    </div>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-primary" />
                    )}
                  </div>
                )}
              />
            </div>

            <div className="space-y-2">
              <FieldLabel icon={<Tag size={12} />} label={t.quick.category} />

              <SearchableSelect
                items={expenseCategories}
                value={selectedCategory}
                placeholder={t.recurring.chooseAnExpenseCategory2}
                onChange={(category) => {
                  setSelectedCategoryId(category.id);
                }}
                getLabel={(category) => category.name}
                getKey={(category) => category.id}
                getParentKey={(category) => category.parentCategoryId}
                searchValue={categorySearch}
                setSearchValue={setCategorySearch}
                isFocused={categoryFocused}
                setIsFocused={setCategoryFocused}
                isOpen={categoryOpen}
                setIsOpen={setCategoryOpen}
                onAdd={() => setShowAddCategory(true)}
                renderIcon={(category) =>
                  category ? (
                    <DynamicIcon
                      name={category.icon}
                      size={20}
                      color="rgb(var(--primary))"
                    />
                  ) : (
                    <Tag size={20} className="text-muted" />
                  )
                }
                renderItem={(category, selected) => (
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: "rgb(var(--primary-soft))",
                      }}
                    >
                      <DynamicIcon
                        name={category.icon}
                        size={16}
                        color="rgb(var(--primary))"
                      />
                    </div>

                    <span className="truncate text-sm font-semibold">
                      {category.name}
                    </span>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-primary" />
                    )}
                  </div>
                )}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_.55fr]">
            <div className="space-y-2">
              <FieldLabel icon={<Repeat2 size={12} />} label={t.recurring.repeats} />

              <SearchableSelect
                items={recurrenceOptions}
                value={selectedFrequency}
                placeholder={t.recurring.chooseHowOften}
                onChange={(option) => setFrequency(option.value)}
                getLabel={(option) => option.label}
                getKey={(option) => option.value}
                searchValue={frequencySearch}
                setSearchValue={setFrequencySearch}
                isFocused={frequencyFocused}
                setIsFocused={setFrequencyFocused}
                isOpen={frequencyOpen}
                setIsOpen={setFrequencyOpen}
                renderIcon={() => (
                  <Repeat2 size={20} className="text-muted" />
                )}
                renderItem={(option, selected) => (
                  <div className="flex w-full items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft">
                      <Repeat2 size={16} className="text-muted" />
                    </div>

                    <div className="flex min-w-0 flex-col items-start">
                      <span className="text-sm font-semibold">{option.label}</span>

                      <span className="text-sm font-medium">
                        {option.description}
                      </span>
                    </div>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-primary" />
                    )}
                  </div>
                )}
              />
            </div>

            <div className="space-y-2">
              <FieldLabel label={t.recurring.interval} />

              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={1}
                  max={365}
                  step={1}
                  value={interval}
                  onChange={(event) => setInterval(event.target.value)}
                  className={fieldInputClass}
                  disabled={disabled}
                />

                <span className="min-w-14 text-sm font-semibold text-muted">
                  {selectedFrequency.unit}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel
              icon={<CalendarDays size={12} />}
              label={t.common.startDate}
            />

            <VietnameseDateInput
              value={startDate}
              onChange={(value) => {
                setStartDate(value);

                if (hasEndDate && endDate < value) {
                  setEndDate(value);
                }
              }}
            />
          </div>

          <div
            className="rounded-xl border border-line bg-subtle p-4"
          >
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={hasEndDate}
                onChange={(event) => {
                  const checked = event.target.checked;

                  setHasEndDate(checked);

                  if (checked && endDate < startDate) {
                    setEndDate(startDate);
                  }
                }}
                className="h-4 w-4 accent-primary"
                disabled={disabled}
              />

              <span>
                <span className="block text-sm font-medium text-ink">
                  {t.recurring.hasAnEndDate}
                </span>

                <span className="block text-sm font-medium text-muted">
                  {t.recurring.turnOffIfThePaymentRepeats}
                </span>
              </span>
            </label>

            {hasEndDate && (
              <div className="mt-4 duration-200">
                <VietnameseDateInput value={endDate} onChange={setEndDate} />
              </div>
            )}
          </div>

          <ToggleRow
            title={t.recurring.active}
            description={t.recurring.activePaymentsAreIncludedInThe}
            checked={isActive}
            onChange={setIsActive}
            disabled={disabled}
            icon={<Repeat2 size={17} />}
          />

          <ToggleRow
            title={t.recurring.remindMeWhenDue}
            description={t.recurring.getANotificationOnTheDue}
            checked={isReminderEnabled}
            onChange={setIsReminderEnabled}
            disabled={disabled}
            icon={<Bell size={17} />}
          />

          <div className="space-y-2">
            <FieldLabel
              icon={<MessageSquare size={12} className="text-primary" />}
              label={t.common.note}
            />

            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t.recurring.moreAboutThisPayment}
              className={`${fieldInputClass} resize-none`}
              maxLength={500}
              disabled={disabled}
            />
          </div>

          <div
            className="flex items-start gap-3 rounded-xl border border-line bg-primary-soft p-4"
          >
            <Info size={17} className="mt-0.5 shrink-0 text-muted" />

            <p className="text-sm font-medium leading-5 text-muted">
              {t.recurring.thisOnlyAddsThePaymentTo}
            </p>
          </div>
        </div>
      </form>

      <AddCategoryModal
        isOpen={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        onSuccess={handleAddCategorySuccess}
        initialData={null}
        onSubmit={async (payload) => {
          await createCategory(payload);
        }}
        onAddChildren={async () => {
          throw new Error(
            t.recurring.youCannotCreateASubcategoryFrom,
          );
        }}
      />

      <AddAccountModal
        isOpen={showAddAccount}
        onClose={() => setShowAddAccount(false)}
        onSuccess={handleAddAccountSuccess}
      />
    </>
  );
}
