import { getT } from "../../utils/i18n";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import SegmentedControl from "../../components/Base/SegmentedControl";

import Layout from "../Layout";
import LayoutSkeleton from "../LayoutSkeleton";

import TransactionForm from "../../components/Transaction/TransactionForm";
import type { TransactionFormSubmitData } from "../../components/Transaction/transactionFormTypes";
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

const recordModes: { value: RecordMode; label: string }[] = [
  { value: "transaction", get label() {
      return getT().transaction.transaction;
    } },
  { value: "recurring", get label() {
      return getT().transaction.recurringPayment;
    } },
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
        getErrorMessage(error, getT().common.couldNotLoadCategoriesOrAccounts),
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
      toast.error(getT().transaction.couldNotRefreshTheAccountBalances);
    }
  }, []);

  const handleCreateTransaction = async (data: TransactionFormSubmitData) => {
    setTransactionSubmitting(true);

    try {
      if (!data.accountId || data.accountId <= 0) {
        throw new Error(t.common.chooseAnAccount2);
      }

      if (!data.amount || data.amount <= 0) {
        throw new Error(t.common.theAmountMustBeGreaterThan);
      }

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
          t.transaction.useTheSeparateTransferFeatureTo,
        );
      }

      if (
        data.type !== TransactionType.Expense &&
        data.type !== TransactionType.Income
      ) {
        throw new Error(t.transaction.thisTransactionTypeIsNotSupported);
      }

      if (!data.userCategoryId || data.userCategoryId <= 0) {
        throw new Error(t.transaction.chooseACategoryForTheTransaction);
      }

      await createTransaction({
        accountId: data.accountId,
        amount: data.amount,
        currency: data.currency,
        type: data.type,
        note: data.note?.trim() || null,
        forecastTreatment: data.forecastTreatment,
        transactionDate: data.transactionFromDate,
        userCategoryId: data.userCategoryId,
        imageUrls: data.imageUrls ?? [],
      });

      await refreshAccounts();
      toast.success(t.record.addSuccess);
    } catch (error) {
      console.error("Create transaction error:", error);
      toast.error(getErrorMessage(error, t.common.error));
      // Ném tiếp để TransactionForm giữ lại dữ liệu đã nhập.
      throw error;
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
      toast.success(t.transaction.recurringPaymentCreated);
    } catch (error) {
      console.error("Create recurring expense error:", error);
      toast.error(getErrorMessage(error, t.transaction.couldNotCreateTheRecurringPayment));
    } finally {
      setRecurringSubmitting(false);
    }
  };

  const createLoanTransaction = async (data: TransactionFormSubmitData) => {
    const loan = data.loan;
    const counterPartyName = loan?.counterPartyName?.trim();

    if (!counterPartyName) {
      throw new Error(t.transaction.enterTheNameOfTheBorrower);
    }

    const duration = Number(loan?.duration ?? 0);

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(t.transaction.theLoanTermMustBeGreater);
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
        <LayoutSkeleton bare />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-3 scroll-smooth">

        <div className="mx-auto max-w-3xl">
          <SegmentedControl
            label={t.transaction.entryType}
            value={recordMode}
            options={recordModes}
            onChange={setRecordMode}
            className="mb-4"
          />

          <div>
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
                  className="btn-primary mt-1 min-h-12 w-full text-base"
                >
                  <span className="flex items-center justify-center gap-2">
                    {recurringSubmitting ? (
                      t.quick.saving
                    ) : (
                      <>
                        {t.common.createRecurringPayment}
                      </>
                    )}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
