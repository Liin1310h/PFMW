import { useTranslation } from "../../hook/useTranslation";
import type { ReactNode } from "react";
import { LayoutGrid } from "lucide-react";

import type { Category } from "../../types/category";

export function CategoryIdentity({
  category,
  small = false,
}: {
  category: Category;
  small?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary ${
          small ? "h-9 w-9" : "h-11 w-11"
        }`}
      >
        <LayoutGrid size={small ? 15 : 18} />
      </div>

      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-ink">
          {category.name}
        </p>

        {category.isFallback && (
          <span className="text-sm font-medium text-muted">
            {t.budget.anotherCategory}
          </span>
        )}
      </div>
    </div>
  );
}

export function AmountInput({
  value,
  currency,
  placeholder,
  disabled = false,
  onChange,
}: {
  value: string;
  currency: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex gap-1 items-center">
      <input
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode="decimal"
        className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-3 text-right text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-primary-soft disabled:text-muted"
      />

      <span className="mt-1 block text-right text-sm font-medium text-muted">
        {currency}
      </span>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-muted">
        {label}
      </span>

      {children}
    </label>
  );
}
