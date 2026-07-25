import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  parseInputToNumber,
} from "../../utils/currencyFormatter";

import { CURRENCIES } from "../../constants/currencies";

const CATEGORY_TYPE_EXPENSE = 1;

type RecurrenceOption = {
  value: RecurringFrequency;
  label: string;
  description: string;
  unit: string;
};

const recurrenceOptions: RecurrenceOption[] = [
  {
    value: RecurringFrequency.Daily,
    label: "Hằng ngày",
    description: "Lặp theo số ngày",
    unit: "ngày",
  },
  {
    value: RecurringFrequency.Weekly,
    label: "Hằng tuần",
    description: "Lặp theo số tuần",
    unit: "tuần",
  },
  {
    value: RecurringFrequency.Monthly,
    label: "Hằng tháng",
    description: "Lặp theo số tháng",
    unit: "tháng",
  },
  {
    value: RecurringFrequency.Yearly,
    label: "Hằng năm",
    description: "Lặp theo số năm",
    unit: "năm",
  },
];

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
  bg-[#FFF9E8] dark:bg-[#263B2B]/80
  text-[#263B2B] dark:text-[#F4E7C5]
  border border-[#D6B56D]/45 dark:border-[#F4E7C5]/10
  p-4 rounded-2xl text-sm font-bold outline-none
  focus:ring-2 focus:ring-[#C86B3C]/35
  placeholder:text-[#8B7A4B]/60
  shadow-sm transition-all
`;

const dateInputClass = `
  w-full rounded-2xl
  border border-[#D6B56D]/45
  bg-[#FFF9E8]
  p-4
  text-sm font-bold
  text-[#263B2B]
  outline-none
  shadow-sm
  transition-all
  focus:ring-2 focus:ring-[#C86B3C]/35
  dark:border-[#F4E7C5]/10
  dark:bg-[#263B2B]/80
  dark:text-[#F4E7C5]
`;

function getTodayValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();

  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

function parseDateParts(value: string) {
  const now = new Date();

  const fallback = {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, "0"),
    day: String(now.getDate()).padStart(2, "0"),
  };

  if (!value) return fallback;

  const [year, month, day] = value.split("-");

  if (!year || !month || !day) {
    return fallback;
  }

  return {
    year,
    month,
    day,
  };
}

function normalizeDateParts(parts: {
  year: string;
  month: string;
  day: string;
}) {
  const year = Number(parts.year);
  const month = Number(parts.month);

  const maxDay = new Date(year, month, 0).getDate();

  const day = Math.min(Number(parts.day), maxDay);

  return {
    year: String(year),
    month: String(month).padStart(2, "0"),
    day: String(day).padStart(2, "0"),
  };
}

function VietnameseDateInput({
  value,
  onChange,
  minYear,
  maxYear,
}: {
  value: string;
  onChange: (value: string) => void;
  minYear?: number;
  maxYear?: number;
}) {
  const parsed = parseDateParts(value);

  const currentYear = new Date().getFullYear();

  const firstYear = minYear ?? currentYear - 2;

  const lastYear = maxYear ?? currentYear + 15;

  const updatePart = (part: "day" | "month" | "year", nextValue: string) => {
    const normalized = normalizeDateParts({
      ...parsed,
      [part]: nextValue,
    });

    onChange(`${normalized.year}-${normalized.month}-${normalized.day}`);
  };

  const daysInMonth = new Date(
    Number(parsed.year),
    Number(parsed.month),
    0,
  ).getDate();

  const dayOptions = Array.from(
    {
      length: daysInMonth,
    },
    (_, index) => String(index + 1).padStart(2, "0"),
  );

  const yearOptions = Array.from(
    {
      length: Math.max(1, lastYear - firstYear + 1),
    },
    (_, index) => String(firstYear + index),
  );

  return (
    <div className="grid grid-cols-3 gap-3">
      <select
        value={parsed.day}
        onChange={(event) => updatePart("day", event.target.value)}
        className={dateInputClass}
        aria-label="Ngày"
      >
        {dayOptions.map((day) => (
          <option key={day} value={day}>
            Ngày {Number(day)}
          </option>
        ))}
      </select>

      <select
        value={parsed.month}
        onChange={(event) => updatePart("month", event.target.value)}
        className={dateInputClass}
        aria-label="Tháng"
      >
        {Array.from(
          {
            length: 12,
          },
          (_, index) => {
            const month = String(index + 1).padStart(2, "0");

            return (
              <option key={month} value={month}>
                Tháng {index + 1}
              </option>
            );
          },
        )}
      </select>

      <select
        value={parsed.year}
        onChange={(event) => updatePart("year", event.target.value)}
        className={dateInputClass}
        aria-label="Năm"
      >
        {yearOptions.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}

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
        formatInputByCurrency(String(initialData.amount), initialData.currency),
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
      toast.error("Vui lòng nhập tên khoản chi định kỳ.");

      return null;
    }

    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      toast.error("Số tiền phải lớn hơn 0.");

      return null;
    }

    if (!selectedAccountId) {
      toast.error("Vui lòng chọn tài khoản.");

      return null;
    }

    if (!selectedCategoryId) {
      toast.error("Vui lòng chọn danh mục chi tiêu.");

      return null;
    }

    if (
      !Number.isInteger(numericInterval) ||
      numericInterval < 1 ||
      numericInterval > 365
    ) {
      toast.error("Khoảng lặp phải là số nguyên từ 1 đến 365.");

      return null;
    }

    if (!startDate) {
      toast.error("Ngày bắt đầu không hợp lệ.");

      return null;
    }

    if (hasEndDate && endDate < startDate) {
      toast.error("Ngày kết thúc không được trước ngày bắt đầu.");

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
        className="mx-auto mb-4 max-w-4xl animate-in rounded-2xl fade-in duration-500"
      >
        <div
          className="group relative mb-5 overflow-hidden rounded-[2rem]
          border border-[#D6B56D]/40 bg-[#FFF9E8]/90 p-2
          shadow-[0_18px_45px_rgba(38,59,43,0.08)]
          dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70"
        >
          <div className="absolute left-0 top-0 h-full w-1.5 bg-[#C86B3C]" />

          <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#D6B56D]/18 blur-3xl" />

          <div className="pointer-events-none absolute -bottom-16 -left-12 h-40 w-40 rounded-full bg-[#C86B3C]/10 blur-3xl" />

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
              className="w-full max-w-[500px] bg-transparent text-center
              text-4xl font-black text-[#263B2B] outline-none
              placeholder:text-[#D6B56D]/55 transition-all
              dark:text-[#F4E7C5] dark:placeholder:text-[#F4E7C5]/25
              sm:text-5xl"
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
                    formatInputByCurrency(rawValue.toString(), nextCurrency),
                  );
                }}
                className="appearance-none rounded-2xl
                border border-[#D6B56D]/45 bg-[#F4E7C5]/80
                py-2.5 pl-3 pr-8 text-sm font-black text-[#9F4D2E]
                outline-none transition-all hover:bg-[#E7C87D]/45
                dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10
                dark:text-[#D6B56D]"
                disabled={disabled}
              >
                {CURRENCIES.map((currencyOption) => (
                  <option
                    key={currencyOption.code}
                    value={currencyOption.code}
                    className="bg-[#FFF9E8] text-[#263B2B]"
                  >
                    {currencyOption.code} ({currencyOption.symbol})
                  </option>
                ))}
              </select>

              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-3 top-1/2
                -translate-y-1/2 text-[#C86B3C]
                transition-transform group-hover/curr:-translate-y-[40%]"
              />
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <FieldLabel icon={<Repeat2 size={12} />} label="Tên khoản chi" />

          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ví dụ: Tiền thuê nhà, Internet, Netflix..."
            className={fieldInputClass}
            maxLength={100}
            disabled={disabled}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel icon={<Landmark size={12} />} label="Tài khoản" />

              <SearchableSelect
                items={safeAccounts}
                value={selectedAccount}
                placeholder="Chọn tài khoản"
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
                      <Landmark size={20} className="text-[#5F8A8B]" />
                    )
                  ) : (
                    <Banknote size={20} className="text-[#6F8F72]" />
                  )
                }
                renderItem={(account, selected) => (
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                        account.type === "Bank"
                          ? "bg-[#5F8A8B]/12"
                          : "bg-[#6F8F72]/15"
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
                          <Landmark size={16} className="text-[#5F8A8B]" />
                        )
                      ) : (
                        <Banknote size={16} className="text-[#6F8F72]" />
                      )}
                    </div>

                    <div className="flex flex-col items-start">
                      <span className="text-sm font-black">{account.name}</span>

                      <span className="text-[9px] font-bold">
                        {Number(account.balance).toLocaleString("vi-VN")}{" "}
                        {account.currency}
                      </span>
                    </div>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-[#C86B3C]" />
                    )}
                  </div>
                )}
              />
            </div>

            <div className="space-y-2">
              <FieldLabel icon={<Tag size={12} />} label="Danh mục" />

              <SearchableSelect
                items={expenseCategories}
                value={selectedCategory}
                placeholder="Chọn danh mục chi tiêu"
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
                      color={category.color}
                    />
                  ) : (
                    <Tag size={20} className="text-[#6F8F72]" />
                  )
                }
                renderItem={(category, selected) => (
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `${category.color}20`,
                      }}
                    >
                      <DynamicIcon
                        name={category.icon}
                        size={16}
                        color={category.color}
                      />
                    </div>

                    <span className="truncate text-sm font-black">
                      {category.name}
                    </span>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-[#C86B3C]" />
                    )}
                  </div>
                )}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_.55fr]">
            <div className="space-y-2">
              <FieldLabel icon={<Repeat2 size={12} />} label="Chu kỳ lặp" />

              <SearchableSelect
                items={recurrenceOptions}
                value={selectedFrequency}
                placeholder="Chọn chu kỳ"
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
                  <Repeat2 size={20} className="text-[#5F8A8B]" />
                )}
                renderItem={(option, selected) => (
                  <div className="flex w-full items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5F8A8B]/12">
                      <Repeat2 size={16} className="text-[#5F8A8B]" />
                    </div>

                    <div className="flex min-w-0 flex-col items-start">
                      <span className="text-sm font-black">{option.label}</span>

                      <span className="text-[9px] font-bold">
                        {option.description}
                      </span>
                    </div>

                    {selected && (
                      <div className="ml-auto h-2 w-2 rounded-full bg-[#C86B3C]" />
                    )}
                  </div>
                )}
              />
            </div>

            <div className="space-y-2">
              <FieldLabel label="Khoảng lặp" />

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

                <span className="min-w-14 text-sm font-black text-[#7A6F45] dark:text-[#F4E7C5]/60">
                  {selectedFrequency.unit}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel
              icon={<CalendarDays size={12} />}
              label="Ngày bắt đầu"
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
            className="rounded-[1.5rem]
            border border-[#D6B56D]/35 bg-[#F4E7C5]/45 p-4
            dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5"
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
                className="h-4 w-4 accent-[#C86B3C]"
                disabled={disabled}
              />

              <span>
                <span className="block text-xs font-black text-[#263B2B] dark:text-[#F4E7C5]">
                  Có ngày kết thúc
                </span>

                <span className="block text-[10px] font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/45">
                  Tắt nếu khoản chi lặp không giới hạn
                </span>
              </span>
            </label>

            {hasEndDate && (
              <div className="mt-4 animate-in fade-in duration-200">
                <VietnameseDateInput value={endDate} onChange={setEndDate} />
              </div>
            )}
          </div>

          <ToggleRow
            title="Kích hoạt khoản chi"
            description="Khoản active sẽ được đưa vào dự báo 7 ngày"
            checked={isActive}
            onChange={setIsActive}
            disabled={disabled}
            icon={<Repeat2 size={17} />}
          />

          <ToggleRow
            title="Nhắc khi đến hạn"
            description="Gửi thông báo vào đúng ngày phát sinh"
            checked={isReminderEnabled}
            onChange={setIsReminderEnabled}
            disabled={disabled}
            icon={<Bell size={17} />}
          />

          <div className="space-y-2">
            <FieldLabel
              icon={<MessageSquare size={12} className="text-[#C86B3C]" />}
              label="Ghi chú"
            />

            <textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Thông tin bổ sung về khoản chi..."
              className={`${fieldInputClass} resize-none`}
              maxLength={500}
              disabled={disabled}
            />
          </div>

          <div
            className="flex items-start gap-3 rounded-[1.5rem]
            border border-[#5F8A8B]/25 bg-[#5F8A8B]/8 p-4"
          >
            <Info size={17} className="mt-0.5 shrink-0 text-[#5F8A8B]" />

            <p className="text-xs font-semibold leading-5 text-[#7A6F45] dark:text-[#F4E7C5]/55">
              Tạo khoản định kỳ chỉ tạo lịch cho Forecast, không tạo giao dịch
              thật và không làm thay đổi số dư tài khoản ngay lúc này.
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
            "Không thể tạo danh mục con từ form khoản chi định kỳ.",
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

function FieldLabel({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[#6F8F72] dark:text-[#D6B56D]">
      {icon}
      {label}
    </label>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
  disabled,
  icon,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
  icon: ReactNode;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-[1.5rem]
      border border-[#D6B56D]/35 bg-[#FFF9E8] p-4
      dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/80"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-[#6F8F72] dark:text-[#D6B56D]">
          {icon}
        </span>

        <div>
          <p className="text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
            {title}
          </p>

          <p className="mt-1 text-[10px] font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/45">
            {description}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#6F8F72]" : "bg-[#BFA66A]/45"
        }`}
        aria-pressed={checked}
        disabled={disabled}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-[#FFF9E8] shadow-sm transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
