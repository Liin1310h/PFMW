import { useTranslation } from "../hook/useTranslation";
import { RotateCcw } from "lucide-react";

import {
  TransactionType,
  TransactionType as TransactionTypeValue,
} from "../types/enum";

interface FilterBarProps {
  type: "all" | TransactionTypeValue;
  setType: (type: "all" | TransactionTypeValue) => void;

  fromDate: string;
  setFromDate: (value: string) => void;

  toDate: string;
  setToDate: (value: string) => void;

  categories: any[];
  selectedCategoryId: number | null;
  setSelectedCategoryId: (value: number | null) => void;

  getCategoryLabel: (category: any) => string;

  onReset: () => void;
}

export default function FilterBar({
  type,
  setType,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  categories,
  selectedCategoryId,
  setSelectedCategoryId,
  getCategoryLabel,
  onReset,
}: FilterBarProps) {
  const { t } = useTranslation();
  const inputClass =
    "w-full rounded-lg bg-surface border border-line px-3 py-3 text-sm font-medium text-ink outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all";

  const labelClass =
    "text-sm font-medium text-muted ";

  return (
    <aside
      className="h-full w-full bg-surface border-l border-line p-4 overflow-y-auto custom-scrollbar"
    >
      <div className="space-y-3">
        <div>
          <h3 className="font-semibold text-muted">
            {t.common.filters}
          </h3>
        </div>

        {/* Loại giao dịch */}
        <div className="space-y-2">
          <label className={labelClass}>{t.common.transactionType}</label>

          <select
            value={type}
            onChange={(e) => {
              const value = e.target.value;

              setType(
                value === "all"
                  ? "all"
                  : (Number(value) as TransactionTypeValue),
              );
            }}
            className={inputClass}
          >
            <option value="all">{t.common.all}</option>
            <option value={TransactionType.Expense}>{t.common.expense}</option>
            <option value={TransactionType.Income}>{t.common.income}</option>
            <option value={TransactionType.Lend}>{t.common.lend}</option>
            <option value={TransactionType.Borrow}>{t.common.borrow2}</option>
            <option value={TransactionType.Transfer}>{t.common.transfer2}</option>
          </select>
        </div>

        {/* Danh mục */}
        <div>
          <label className={labelClass}>{t.quick.category}</label>

          <select
            value={selectedCategoryId ?? ""}
            onChange={(e) =>
              setSelectedCategoryId(
                e.target.value ? Number(e.target.value) : null,
              )
            }
            className={inputClass}
          >
            <option value="">{t.common.allCategories}</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {getCategoryLabel(category)}
              </option>
            ))}
          </select>
        </div>

        {/* Ngày bắt đầu */}
        <div className="space-y-2">
          <label className={labelClass}>{t.common.fromDate}</label>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Ngày kết thúc */}
        <div className="space-y-2">
          <label className={labelClass}>{t.common.toDate}</label>

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Reset */}
        <button
          type="button"
          onClick={onReset}
          className="w-full rounded-lg py-3.5 bg-subtle hover:bg-subtle border border-line text-muted font-semibold text-xs transition-all flex items-center justify-center gap-2 mt-3"
        >
          <RotateCcw size={14} strokeWidth={3} />
          {t.filter.reset}
        </button>
      </div>
    </aside>
  );
}
