import { useTranslation } from "../../hook/useTranslation";
import type { PlannedExpense } from "../../services/forecastService";
import { formatMoney } from "../../utils/formatMoney";
import { formatFullDate } from "./dashboardHelpers";

interface Props {
  loading: boolean;
  items: PlannedExpense[];
  currency: string;
}

export default function PlannedExpensesCard({ loading, items, currency }: Props) {
  const { t } = useTranslation();
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{t.dashboard.plannedTitle}</h2>

      {loading && items.length === 0 ? (
        <div className="mt-3 h-24 animate-pulse rounded-lg bg-subtle" />
      ) : items.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          {t.dashboard.plannedEmpty}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {items.map((item) => (
            <li
              key={`${item.recurringTransactionId}-${item.loanId ?? 0}-${item.loanPeriod ?? 0}-${item.date}`}
              className="flex items-baseline justify-between gap-4 py-3 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{item.name}</p>
                <p className="truncate text-sm text-muted">
                  {[formatFullDate(item.date), item.categoryName, item.accountName]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <p className="shrink-0 font-semibold">
                {formatMoney(item.amount, item.currency || currency)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
