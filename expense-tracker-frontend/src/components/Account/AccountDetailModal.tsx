import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import {
  X,
  Landmark,
  Banknote,
  Loader2,
} from "lucide-react";
import ModalPortal from "../Base/ModalPortal";
import { TransactionType } from "../../types/enum";
import SummaryStrip from "../Base/SummaryStrip";
import { amountSign, formatMoney } from "../../utils/formatMoney";
import { formatDay } from "../../utils/formatDate";

interface AccountTransaction {
  id: number;
  amount: number;
  currency: string;
  type: number;
  note: string | null;
  transactionDate: string;
  categoryName?: string | null;
}

interface AccountDetail {
  id: number;
  name: string;
  type: string;
  currency: string;
  balance: number;
  logo?: string | null;

  transactionCountThisMonth: number;
  totalInThisMonth: number;
  totalOutThisMonth: number;
  transactionsThisMonth: AccountTransaction[];
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  account: AccountDetail | null;
  loading?: boolean;
}

export default function AccountDetailModal({
  isOpen,
  onClose,
  account,
  loading = false,
}: Props) {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const monthTransactions = account?.transactionsThisMonth ?? [];
  const isBank = account?.type === "Bank";

  return (
    <ModalPortal onClose={onClose}>
    <div className="absolute inset-0 z-[100] h-full flex items-center justify-center">
      <div
        className="absolute inset-0 bg-scrim h-full"
        onClick={onClose}
      />

      <div
        className="relative w-full max-w-3xl max-h-[calc(100%-1.5rem)] overflow-auto rounded-xl bg-surface border border-line shadow-overlay"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-20 h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink flex items-center justify-center"
        >
          <X size={18} />
        </button>

        {loading || !account ? (
          <div className="min-h-[420px] flex flex-col items-center justify-center gap-3 text-muted">
            <Loader2 size={32} className="animate-spin" />
            <p className="text-sm font-medium">
              {t.account.loadingAccountDetails}
            </p>
          </div>
        ) : (
          <div className="p-6 overflow-y-auto max-h-[90vh] custom-scrollbar">
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-xl flex items-center justify-center bg-subtle"
              >
                {isBank ? (
                  account.logo ? (
                    <img
                      src={account.logo}
                      alt={account.name}
                      className="w-10 h-10 object-contain"
                    />
                  ) : (
                    <Landmark size={30} className="text-muted" />
                  )
                ) : (
                  <Banknote size={30} className="text-muted" />
                )}
              </div>

              <div>
                <h2 className="text-xl font-semibold text-ink">
                  {account.name}
                </h2>
                <p className="text-sm font-medium text-muted">
                  {isBank ? t.account.bankAccount : t.account.cash}, {account.currency}
                </p>
              </div>
            </div>

            <p className="mt-5 text-sm text-muted">{t.dashboard.currentBalance}</p>
            <p className="text-3xl font-semibold tracking-tight">
              {formatMoney(account.balance ?? 0, account.currency)}
            </p>

            <div className="mt-4">
              <SummaryStrip
                items={[
                  {
                    label: t.account.moneyInThisMonth,
                    value: formatMoney(
                      account.totalInThisMonth,
                      account.currency,
                    ),
                  },
                  {
                    label: t.account.moneyOutThisMonth,
                    value: formatMoney(
                      account.totalOutThisMonth,
                      account.currency,
                    ),
                  },
                  {
                    label: t.common.transactions2,
                    value: account.transactionCountThisMonth,
                  },
                ]}
              />
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold">
                {t.account.transactionsThisMonth}
              </h3>

              <div className="divide-y divide-line">
                {monthTransactions.length > 0 ? (
                  monthTransactions.map((t) => {
                    const isIn =
                      t.type === TransactionType.Income ||
                      t.type === TransactionType.Borrow;

                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">
                              {t.note || t.categoryName || getT().account.noNote}
                            </p>
                            <p className="text-sm font-medium text-muted">
                              {formatDay(t.transactionDate)}
                            </p>
                          </div>
                        </div>

                        <p
                          className={`text-sm font-semibold whitespace-nowrap ${
                            isIn ? "text-primary" : "text-ink"
                          }`}
                        >
                          {amountSign(t.type)}
                          {formatMoney(t.amount, t.currency)}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-center text-sm font-medium text-muted py-6">
                    {t.account.noTransactionsThisMonth}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}
