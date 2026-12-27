import { useTranslation } from "../../hook/useTranslation";
import { Edit2, Trash2 } from "lucide-react";

import type { BudgetRow } from "../../types/budget";
import { formatMoney } from "../../utils/formatMoney";
import { DynamicIcon } from "../Base/DynamicIcon";
import IconButton from "../Base/IconButton";
import OLyBar from "../Base/OLyBar";

interface Props {
  row: BudgetRow;
  onEdit: (row: BudgetRow) => void;
  onDelete: () => void | Promise<void>;
}

export default function BudgetItem({ row, onEdit, onDelete }: Props) {
  const { t } = useTranslation();
  const hasBudget = row.amount > 0;
  const isOver = hasBudget && row.remaining < 0;

  return (
    <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-4 py-4 lg:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1.6fr)_auto] lg:gap-x-5 lg:px-5">
      <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft">
        <DynamicIcon
          name={row.categoryIcon || "Tag"}
          size={18}
          color="rgb(var(--primary))"
        />
      </span>

      <div className="min-w-0">
        <p className="truncate font-medium">{row.categoryName}</p>
        <p
          className={`text-sm ${isOver ? "font-medium text-danger" : "text-muted"}`}
        >
          {!hasBudget
            ? t.budget.notSet
            : isOver
              ? `${t.budget.overBy} ${formatMoney(-row.remaining, row.currency)}`
              : `${t.budget.left} ${formatMoney(row.remaining, row.currency)}`}
          {row.status === "warning" && !isOver && ` · ${t.budget.almostOut}`}
        </p>
      </div>

      <div className="flex lg:order-last">
        <IconButton
          label={row.budgetId ? t.budget.editBudget : t.budget.setBudget}
          onClick={() => onEdit(row)}
        >
          <Edit2 />
        </IconButton>
        {typeof row.budgetId === "number" && (
          <IconButton
            label={t.budget.deleteBudget}
            danger
            onClick={() => void onDelete()}
          >
            <Trash2 />
          </IconButton>
        )}
      </div>

      <div className="col-span-3 lg:col-span-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
          <span>
            {formatMoney(row.spent, row.currency)}{" "}
            <span className="text-muted">
              / {formatMoney(row.amount, row.currency)}
            </span>
          </span>
          <span className={isOver ? "font-medium text-danger" : "text-muted"}>
            {hasBudget ? `${row.percent.toFixed(0)}%` : ""}
          </span>
        </div>
        <OLyBar
          percent={hasBudget ? row.percent : 0}
          label={`${t.budget.budgetUsage}: ${row.categoryName}`}
        />
        {row.originalAmount !== row.amount && (
          <p className="mt-1 text-sm text-muted">
            {t.budget.original}: {formatMoney(row.originalAmount, row.currency)}
          </p>
        )}
      </div>
    </div>
  );
}
