import { Link } from "react-router-dom";

import { useTranslation } from "../../hook/useTranslation";
import {
  TransactionType,
  type TransactionType as TransactionTypeValue,
} from "../../types/enum";
import { amountSign, formatMoney } from "../../utils/formatMoney";
import { formatDay } from "../../utils/formatDate";

export type RecentTransaction = {
  id: number;
  amount: number;
  currency?: string;
  type: TransactionTypeValue;
  note?: string | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  accountName?: string | null;
  transactionDate?: string;
};

const isMoneyIn = (type: TransactionTypeValue) =>
  type === TransactionType.Income || type === TransactionType.Borrow;

interface Props {
  transactions: RecentTransaction[];
  currency: string;
}

export default function RecentTransactionsCard({
  transactions,
  currency,
}: Props) {
  const { t } = useTranslation();

  const typeLabels: Partial<Record<TransactionTypeValue, string>> = {
    [TransactionType.Transfer]: t.common.transfer,
    [TransactionType.Borrow]: t.common.borrow,
    [TransactionType.Lend]: t.common.lend,
    [TransactionType.Income]: t.common.income,
    [TransactionType.Expense]: t.common.expense,
  };

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t.dashboard.justAdded}</h2>
        <Link
          to="/history"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
        >
          {t.dashboard.viewAll}
        </Link>
      </div>

      {transactions.length === 0 ? (
        <p className="text-sm text-muted">
          {t.dashboard.recentEmpty}
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {transactions.slice(0, 6).map((item) => {
            const label = item.categoryName || typeLabels[item.type];
            const note = item.note?.trim();
            const title = note && note !== "0" ? note : label;

            return (
              <li
                key={item.id}
                className="flex items-baseline justify-between gap-4 py-2.5 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{title}</p>
                  <p className="truncate text-sm text-muted">
                    {[
                      title === label ? typeLabels[item.type] : label,
                      item.transactionDate &&
                        formatDay(item.transactionDate),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <p
                  className={`shrink-0 font-semibold ${
                    isMoneyIn(item.type) ? "text-primary" : ""
                  }`}
                >
                  {amountSign(item.type)}
                  {formatMoney(item.amount, item.currency || currency)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
