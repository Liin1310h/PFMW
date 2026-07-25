import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowRight,
  CalendarClock,
  ChevronRight,
  ReceiptText,
} from "lucide-react";

import Layout from "../Layout";
import LayoutSkeleton from "../LayoutSkeleton";

import TransactionForm, {
  type TransactionFormSubmitData,
} from "../../components/Transaction/TransactionForm";
import RecurringExpenseForm, {
  type RecurringExpenseSubmitData,
} from "../../components/Transaction/RecurringExpenseForm";

import { createTransaction } from "../../services/transactionsService";
import { createLoan } from "../../services/loanService";
import { createRecurringTransaction } from "../../services/recurringTransactionService";
import { getCategories } from "../../services/categoriesService";
import { getAccounts } from "../../services/accountsService";

import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";

import {
  TransactionType,
  InterestUnit,
  DurationUnit,
  ReminderFrequency,
  LoanCounterPartyType,
  RepaymentMethod,
  PrepaymentPolicy,
} from "../../types/enum";
import type { Category } from "../../types/category";
import type { Account } from "../../types/account";
import { getErrorMessage } from "../../utils/getErrorMessage";

type RecordMode = "transaction" | "recurring";

const recordModes: Array<{
  value: RecordMode;
  title: string;
  description: string;
  icon: typeof ReceiptText;
}> = [
  {
    value: "transaction",
    title: "Giao dịch thông thường",
    description: "Thu, chi, cho vay hoặc đi vay",
    icon: ReceiptText,
  },
  {
    value: "recurring",
    title: "Khoản chi định kỳ",
    description: "Tạo lịch chi dùng cho dự báo",
    icon: CalendarClock,
  },
];

export default function RecordPage() {
  const { t } = useTranslation();
  const { currency } = useSettings();

  const [recordMode, setRecordMode] = useState<RecordMode>("transaction");
  const [transactionSubmitting, setTransactionSubmitting] = useState(false);
  const [recurringSubmitting, setRecurringSubmitting] = useState(false);
  const [metaLoading, setMetaLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recurringFormKey, setRecurringFormKey] = useState(0);

  const loadMetaData = useCallback(async () => {
    try {
      setMetaLoading(true);

      const [categoryData, accountData] = await Promise.all([
        getCategories(),
        getAccounts(),
      ]);

      setCategories(Array.isArray(categoryData) ? categoryData : []);
      setAccounts(
        Array.isArray(accountData?.accounts) ? accountData.accounts : [],
      );
    } catch (error) {
      console.error("Load record metadata error:", error);
      toast.error(
        getErrorMessage(error, "Không thể tải danh mục hoặc tài khoản."),
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetaData();
  }, [loadMetaData]);

  const refreshAccounts = useCallback(async () => {
    try {
      const accountData = await getAccounts();

      setAccounts(
        Array.isArray(accountData?.accounts) ? accountData.accounts : [],
      );
    } catch (error) {
      console.error("Refresh accounts error:", error);
      toast.error("Không thể cập nhật số dư tài khoản.");
    }
  }, []);

  const handleCreateTransaction = async (data: TransactionFormSubmitData) => {
    if (!data.accountId || data.accountId <= 0) {
      toast.error("Vui lòng chọn tài khoản.");
      return;
    }

    if (!data.amount || data.amount <= 0) {
      toast.error("Số tiền phải lớn hơn 0.");
      return;
    }

    setTransactionSubmitting(true);

    try {
      if (
        data.type === TransactionType.Lend ||
        data.type === TransactionType.Borrow
      ) {
        await createLoanTransaction(data);
        await refreshAccounts();
        toast.success(t.record.addLoanSuccess);
        return;
      }

      if (data.type === TransactionType.Transfer) {
        throw new Error(
          "Chuyển tiền phải được thực hiện bằng chức năng chuyển tiền riêng.",
        );
      }

      if (
        data.type !== TransactionType.Expense &&
        data.type !== TransactionType.Income
      ) {
        throw new Error("Loại giao dịch không được hỗ trợ.");
      }

      if (!data.userCategoryId || data.userCategoryId <= 0) {
        throw new Error("Vui lòng chọn danh mục cho giao dịch.");
      }

      await createTransaction({
        accountId: data.accountId,
        amount: data.amount,
        currency: data.currency,
        type: data.type,
        note: data.note?.trim() || null,
        transactionDate: data.transactionFromDate,
        userCategoryId: data.userCategoryId,
        imageUrls: data.imageUrls ?? [],
      });

      await refreshAccounts();
      toast.success(t.record.addSuccess);
    } catch (error) {
      console.error("Create transaction error:", error);
      toast.error(getErrorMessage(error, t.common.error));
    } finally {
      setTransactionSubmitting(false);
    }
  };

  const handleCreateRecurringExpense = async (
    data: RecurringExpenseSubmitData,
  ) => {
    setRecurringSubmitting(true);

    try {
      await createRecurringTransaction({
        name: data.name.trim(),
        amount: data.amount,
        currency: data.currency,
        frequency: data.frequency,
        interval: data.interval,
        startDate: data.startDate,
        endDate: data.endDate || null,
        accountId: data.accountId,
        userCategoryId: data.userCategoryId,
        note: data.note?.trim() || null,
        isActive: data.isActive,
        isReminderEnabled: data.isReminderEnabled,
      });

      setRecurringFormKey((current) => current + 1);
      toast.success("Đã tạo khoản chi định kỳ.");
    } catch (error) {
      console.error("Create recurring expense error:", error);
      toast.error(getErrorMessage(error, "Không thể tạo khoản chi định kỳ."));
    } finally {
      setRecurringSubmitting(false);
    }
  };

  const createLoanTransaction = async (data: TransactionFormSubmitData) => {
    const loan = data.loan;
    const counterPartyName = loan?.counterPartyName?.trim();

    if (!counterPartyName) {
      throw new Error("Vui lòng nhập tên bên vay hoặc bên cho vay.");
    }

    const duration = Number(loan?.duration ?? 0);

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error("Thời hạn khoản vay phải lớn hơn 0.");
    }

    await createLoan({
      counterPartyType: loan?.counterPartyType ?? LoanCounterPartyType.Personal,
      counterPartyName,
      principalAmount: data.amount,
      currency: data.currency,
      interestRate: loan?.interestRate ?? 0,
      interestUnit: loan?.interestUnit ?? InterestUnit.PercentPerMonth,
      duration,
      durationUnit: loan?.durationUnit ?? DurationUnit.Month,
      startDate: data.transactionFromDate,
      isLending: data.type === TransactionType.Lend,
      accountId: data.accountId,
      note: data.note?.trim() || null,
      repaymentMethod: loan?.repaymentMethod ?? RepaymentMethod.NoInterest,
      prepaymentPolicy: loan?.prepaymentPolicy ?? PrepaymentPolicy.NotAllowed,
      allocationStrategy: loan?.allocationStrategy ?? null,
      lateFeeRate: loan?.lateFeeRate ?? null,
      paymentDayOfMonth: loan?.paymentDayOfMonth ?? null,
      isInterestAccruedDaily: loan?.isInterestAccruedDaily ?? false,
      isRecurringReminder: loan?.isRecurringReminder ?? false,
      reminderBeforeDays: loan?.reminderBeforeDays ?? 0,
      reminderFrequency: loan?.reminderFrequency ?? ReminderFrequency.Monthly,
    });
  };

  if (metaLoading) {
    return (
      <Layout>
        <LayoutSkeleton />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-3 scroll-smooth">
        <div className="pointer-events-none absolute top-40 -right-12 h-56 w-56 rounded-full bg-[#C86B3C]/12 blur-3xl" />
        <div className="pointer-events-none absolute bottom-10 left-1/3 h-48 w-48 rounded-full bg-[#6F8F72]/12 blur-3xl" />

        <div
          className="relative z-10 mx-auto grid max-w-8xl grid-cols-1
          items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)_300px]"
        >
          <aside
            className="rounded-[2rem]
            border border-[#D6B56D]/40 bg-[#FFF9E8]/90
            p-2 backdrop-blur-sm
            dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70
            lg:sticky lg:top-0"
          >
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {recordModes.map((mode) => {
                const active = recordMode === mode.value;
                const Icon = mode.icon;

                return (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => setRecordMode(mode.value)}
                    className={`group flex min-w-0 items-center gap-3 rounded-[1.45rem]
                    px-3 py-3 text-left transition-all active:scale-[0.98]
                    ${
                      active
                        ? "bg-[#263B2B] text-[#F4E7C5] shadow-[0_12px_28px_rgba(38,59,43,0.18)] dark:bg-[#F4E7C5] dark:text-[#263B2B]"
                        : "text-[#7A6F45] hover:bg-[#F4E7C5]/70 dark:text-[#F4E7C5]/65 dark:hover:bg-[#F4E7C5]/10"
                    }`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        active
                          ? "bg-[#FFF4D8]/12 dark:bg-[#263B2B]/10"
                          : mode.value === "transaction"
                            ? "bg-[#C86B3C]/12 text-[#C86B3C]"
                            : "bg-[#6F8F72]/14 text-[#6F8F72]"
                      }`}
                    >
                      <Icon size={18} />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-black uppercase tracking-wide lg:normal-case lg:tracking-normal">
                        {mode.title}
                      </span>

                      <span
                        className={`mt-0.5 hidden text-[10px] font-semibold leading-4 lg:block ${
                          active
                            ? "text-[#F4E7C5]/60 dark:text-[#263B2B]/55"
                            : "text-[#7A6F45]/65 dark:text-[#F4E7C5]/40"
                        }`}
                      >
                        {mode.description}
                      </span>
                    </span>

                    <ChevronRight
                      size={15}
                      className={`hidden shrink-0 transition-transform lg:block ${
                        active ? "translate-x-0.5" : "opacity-35"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </aside>

          <main className="min-w-0 w-full max-w-6xl mx-auto">
            {recordMode === "transaction" ? (
              <TransactionForm
                categories={categories}
                accounts={accounts}
                onMetaChange={loadMetaData}
                onSubmit={handleCreateTransaction}
                loading={transactionSubmitting}
              />
            ) : (
              <>
                <RecurringExpenseForm
                  key={recurringFormKey}
                  formId="record-recurring-expense-form"
                  categories={categories}
                  accounts={accounts}
                  defaultCurrency={currency}
                  onMetaChange={loadMetaData}
                  onSubmit={handleCreateRecurringExpense}
                  loading={recurringSubmitting}
                />

                <button
                  type="submit"
                  form="record-recurring-expense-form"
                  disabled={recurringSubmitting}
                  className={`mx-auto mt-1 block w-full max-w-4xl rounded-[2.5rem]
                  bg-[#C86B3C] py-4 text-xs font-black uppercase
                  tracking-widest text-[#FFF4D8]
                  shadow-[0_18px_45px_rgba(38,59,43,0.18)]
                  transition-all active:scale-[0.97]
                  ${
                    recurringSubmitting
                      ? "cursor-not-allowed opacity-70"
                      : "hover:-translate-y-0.5 hover:bg-[#9F4D2E]"
                  }`}
                >
                  <span className="flex items-center justify-center gap-2">
                    {recurringSubmitting ? (
                      "Đang lưu..."
                    ) : (
                      <>
                        Tạo khoản định kỳ
                        <ArrowRight size={20} />
                      </>
                    )}
                  </span>
                </button>
              </>
            )}
          </main>
        </div>
      </div>
    </Layout>
  );
}
