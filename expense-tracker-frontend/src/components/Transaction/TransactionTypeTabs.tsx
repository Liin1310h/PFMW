import { useTranslation } from "../../hook/useTranslation";
import {
  TransactionType,
  type TransactionType as TransactionTypeValue,
} from "../../types/enum";

const transactionTypes = [
  TransactionType.Expense,
  TransactionType.Income,
  TransactionType.Lend,
  TransactionType.Borrow,
];

interface Props {
  type: TransactionTypeValue;
  isEdit?: boolean;
  onChange: (type: TransactionTypeValue) => void;
}

export default function TransactionTypeTabs({
  type,
  isEdit,
  onChange,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="mb-4 flex rounded-lg bg-subtle p-1">
      {transactionTypes.map((id) => {
        const isActive = type === id;

        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            disabled={Boolean(isEdit)}
            title={
              isEdit
                ? t.transaction.youCannotChangeTheTypeOf
                : undefined
            }
            className={`min-h-10 flex-1 rounded-md text-sm transition-colors disabled:cursor-not-allowed ${
              isActive
                ? "bg-surface font-medium text-primary"
                : "text-muted enabled:hover:text-ink"
            }`}
            aria-pressed={isActive}
          >
            {id === TransactionType.Expense
              ? t.common.expense
              : id === TransactionType.Income
                ? t.common.income
                : id === TransactionType.Lend
                  ? t.common.lend
                  : t.common.borrow}
          </button>
        );
      })}
    </div>
  );
}
