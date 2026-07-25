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
    <div className="grid grid-cols-4 gap-4 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-[2rem]">
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          onClick={() => onSelect(cat.id)}
          className={`flex flex-col items-center gap-2 p-3 rounded-2xl transition-all ${
            selectedId === cat.id
              ? "bg-white dark:bg-gray-900 shadow-md scale-105"
              : "opacity-60 hover:opacity-100"
          }`}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center shadow-sm"
            style={{ backgroundColor: `${cat.color}20` }} // Màu nền nhạt 20%
          >
            <DynamicIcon name={cat.icon} color={cat.color} size={24} />
          </div>

          <span className="text-[10px] font-black uppercase tracking-tighter text-gray-500">
            {cat.name}
          </span>

          {isExpenseCategory(cat.type) && (
            <span className="text-[8px] font-bold uppercase tracking-tight text-gray-400">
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
      return "Bắt buộc";

    case SpendingPriority.Flexible:
      return "Linh hoạt";

    case SpendingPriority.Discretionary:
      return "Tùy ý";

    case SpendingPriority.Essential:
    default:
      return "Thiết yếu";
  }
}
