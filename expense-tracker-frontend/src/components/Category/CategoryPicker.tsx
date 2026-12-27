import { getT } from "../../utils/i18n";
import { DynamicIcon } from "../Base/DynamicIcon";

import type { Category } from "../../types/category";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

interface CategoryPickerProps {
  categories: Category[];
  selectedId: number | null;
  onSelect: (categoryId: number) => void;
}

export const CategoryPicker = ({
  categories,
  selectedId,
  onSelect,
}: CategoryPickerProps) => {
  return (
    <div className="grid grid-cols-4 gap-4 p-4 bg-surface rounded-xl">
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          onClick={() => onSelect(cat.id)}
          className={`flex flex-col items-center gap-2 p-3 rounded-lg transition-all ${
            selectedId === cat.id
              ? "bg-surface scale-105"
              : "opacity-60 hover:opacity-100"
          }`}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center"
            style={{ backgroundColor: "rgb(var(--primary-soft))" }} // Màu nền nhạt 20%
          >
            <DynamicIcon name={cat.icon} color="rgb(var(--primary))" size={24} />
          </div>

          <span className="text-sm font-medium text-muted">
            {cat.name}
          </span>

          {isExpenseCategory(cat.type) && (
            <span className="text-sm font-medium tracking-tight text-muted">
              {getSpendingPriorityLabel(cat.spendingPriority)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

function isExpenseCategory(type: Category["type"]): boolean {
  return type === 1;
}

function getSpendingPriorityLabel(
  value?: SpendingPriorityValue | null,
): string {
  switch (value ?? SpendingPriority.Essential) {
    case SpendingPriority.Mandatory:
      return getT().dashboard.prioMandatory;

    case SpendingPriority.Flexible:
      return getT().dashboard.prioFlexible;

    case SpendingPriority.Discretionary:
      return getT().common.optional;

    case SpendingPriority.Essential:
    default:
      return getT().dashboard.prioEssential;
  }
}
