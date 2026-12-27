import { useTranslation } from "../../hook/useTranslation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";

import ModalPortal from "../Base/ModalPortal";
import RecurringExpenseForm, {
  type RecurringExpenseSubmitData,
} from "./RecurringExpenseForm";

import type { Category } from "../../types/category";
import type { Account } from "../../types/account";

import type { RecurringTransaction } from "../../types/recurringTransaction";

type Props = {
  isOpen: boolean;

  initialData?: RecurringTransaction | null;

  categories: Category[];
  accounts: Account[];

  defaultCurrency: string;

  loading?: boolean;

  onClose: () => void;

  onMetaChange?: () => Promise<void>;

  onSubmit: (
    data: RecurringExpenseSubmitData,
    id?: number,
  ) => Promise<void> | void;
};

const FORM_ID = "recurring-transaction-modal-form";

export default function RecurringTransactionModal({
  isOpen,
  initialData = null,
  categories,
  accounts,
  defaultCurrency,
  loading = false,
  onClose,
  onMetaChange,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);

  const disabled = loading || submitting;

  const isEditing = Boolean(initialData);

  useEffect(() => {
    if (!isOpen) {
      setSubmitting(false);
      return;
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (data: RecurringExpenseSubmitData) => {
    await onSubmit(data, initialData?.id);

    onClose();
  };

  return (
    <ModalPortal onClose={disabled ? undefined : onClose}>
    <div className="absolute inset-0 flex items-center justify-center bg-scrim p-4">
      <button
        type="button"
        aria-label={t.recurring.closeDialog}
        className="absolute inset-0 cursor-default"
        onClick={disabled ? undefined : onClose}
      />

      <section
        className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay"
      >

        <header
          className="relative z-10 flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6"
        >
          <div>

            <h2
              className="mt-1 text-xl font-semibold text-ink"
            >
              {isEditing
                ? t.recurring.editRecurringPayment
                : t.recurring.addRecurringPayment}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink transition-all hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t.common.close}
          >
            <X size={18} />
          </button>
        </header>

        <div className="relative z-10 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <RecurringExpenseForm
            formId={FORM_ID}
            categories={categories}
            accounts={accounts}
            defaultCurrency={defaultCurrency}
            initialData={initialData}
            loading={loading}
            onMetaChange={onMetaChange}
            onSubmittingChange={setSubmitting}
            onSubmit={handleSubmit}
          />
        </div>

        <footer
          className="relative z-10 flex flex-col-reverse gap-3 border-t border-line bg-surface px-5 py-4 sm:flex-row sm:justify-end sm:px-6"
        >
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="rounded-lg bg-subtle px-7 py-3.5 text-sm font-medium text-muted transition-all hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.common.cancel2}
          </button>

          <button
            type="submit"
            form={FORM_ID}
            disabled={disabled}
            className="rounded-lg bg-primary px-8 py-3.5 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
          >
            {disabled
              ? t.quick.saving
              : isEditing
                ? t.recurring.update
                : t.common.createRecurringPayment}
          </button>
        </footer>
      </section>
    </div>
    </ModalPortal>
  );
}
