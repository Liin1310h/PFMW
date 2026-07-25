import { useEffect, useState } from "react";
import { X } from "lucide-react";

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

  useEffect(() => {
    if (!isOpen || disabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, disabled, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (data: RecurringExpenseSubmitData) => {
    await onSubmit(data, initialData?.id);

    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#263B2B]/78 p-4 backdrop-blur-xl">
      <button
        type="button"
        aria-label="Đóng hộp thoại"
        className="absolute inset-0 cursor-default"
        onClick={disabled ? undefined : onClose}
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="recurring-transaction-modal-title"
        className="relative z-10 flex max-h-[94vh] w-full max-w-5xl
        flex-col overflow-hidden rounded-[2rem]
        border border-[#D6B56D]/50 bg-[#FFF9E8]
        shadow-[0_30px_90px_rgba(0,0,0,0.38)]
        dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#D6B56D]/20 blur-3xl" />

        <header
          className="relative z-10 flex items-start justify-between gap-4
          border-b border-[#D6B56D]/25 px-5 py-4
          dark:border-[#F4E7C5]/10 sm:px-6"
        >
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#6F8F72] dark:text-[#D6B56D]">
              Khoản chi định kỳ
            </p>

            <h2
              id="recurring-transaction-modal-title"
              className="mt-1 text-xl font-black text-[#263B2B] dark:text-[#F4E7C5]"
            >
              {isEditing
                ? "Chỉnh sửa khoản chi định kỳ"
                : "Thêm khoản chi định kỳ"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="flex h-10 w-10 shrink-0 items-center justify-center
            rounded-2xl bg-[#F4E7C5]/70 text-[#263B2B]
            transition-all hover:bg-[#C86B3C] hover:text-[#FFF4D8]
            disabled:cursor-not-allowed disabled:opacity-50
            dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]"
            aria-label="Đóng"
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
          className="relative z-10 flex flex-col-reverse gap-3
          border-t border-[#D6B56D]/25 bg-[#FFF9E8]/95
          px-5 py-4 backdrop-blur
          dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/95
          sm:flex-row sm:justify-end sm:px-6"
        >
          <button
            type="button"
            onClick={onClose}
            disabled={disabled}
            className="rounded-2xl bg-[#F4E7C5]/75 px-7 py-3.5
            text-xs font-black uppercase text-[#7A6F45]
            transition-all hover:bg-[#E7C87D]/55
            disabled:cursor-not-allowed disabled:opacity-50
            dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
          >
            Hủy
          </button>

          <button
            type="submit"
            form={FORM_ID}
            disabled={disabled}
            className="rounded-2xl bg-[#C86B3C] px-8 py-3.5
            text-xs font-black uppercase text-[#FFF4D8]
            shadow-[0_14px_32px_rgba(200,107,60,0.22)]
            transition-all hover:bg-[#9F4D2E]
            disabled:cursor-not-allowed disabled:opacity-50"
          >
            {disabled
              ? "Đang lưu..."
              : isEditing
                ? "Cập nhật"
                : "Tạo khoản định kỳ"}
          </button>
        </footer>
      </section>
    </div>
  );
}
