import {
  Archive,
  Edit2,
  PlusCircle,
  RotateCcw,
  Trash2,
} from "lucide-react";

import type { Category } from "../../types/category";
import { DynamicIcon } from "../Base/DynamicIcon";
import ActionMenu, { type ActionItem } from "../Base/ActionMenu";
import { useTranslation } from "../../hook/useTranslation";
import {
  getSpendingPriorityClass,
  getSpendingPriorityLabel,
  isExpenseCategory,
  type CategoryNode,
} from "./categoryTree";

interface CategoryActions {
  onEdit: (category: Category) => void;
  onAddChild?: (category: Category) => void;
  onRestore: (category: Category) => void;
  onArchive: (category: Category) => void;
  onDelete: (category: Category) => void;
}

interface CategoryGroupCardProps extends CategoryActions {
  category: CategoryNode;
  viewMode: "grid" | "list";
}

function CategoryMenu({
  category,
  onEdit,
  onAddChild,
  onRestore,
  onArchive,
  onDelete,
}: CategoryActions & { category: Category }) {
  const { t } = useTranslation();
  const items: ActionItem[] = [];

  if (!category.isArchived && !category.isFallback) {
    items.push({
      label: t.common.edit,
      icon: <Edit2 />,
      onSelect: () => onEdit(category),
    });
  }
  if (!category.isArchived && onAddChild) {
    items.push({
      label: t.category.addChild,
      icon: <PlusCircle />,
      onSelect: () => onAddChild(category),
    });
  }
  if (!category.isFallback) {
    items.push(
      category.isArchived
        ? {
            label: t.category.restore,
            icon: <RotateCcw />,
            onSelect: () => onRestore(category),
          }
        : {
            label: t.category.archive,
            icon: <Archive />,
            onSelect: () => onArchive(category),
          },
      {
        label: t.category.deleteForever,
        icon: <Trash2 />,
        danger: true,
        onSelect: () => onDelete(category),
      },
    );
  }

  return (
    <ActionMenu
      label={`${t.common.moreActions} ${category.name}`}
      items={items}
    />
  );
}

export function CategoryGroupCard({
  category,
  viewMode,
  ...actions
}: CategoryGroupCardProps) {
  // Không dùng overflow-hidden hay opacity ở đây: menu "⋯" sẽ bị cắt hoặc mờ theo.
  return (
    <section
      className={`rounded-xl border border-line bg-surface ${
        viewMode === "grid" ? "p-3 sm:p-4" : "px-4 py-2.5"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <CategoryIdentity category={category} isRoot />
        <CategoryMenu category={category} {...actions} />
      </div>

      {category.children.length > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          {category.children.map((child) => (
            <div
              key={child.id}
              className="flex items-center justify-between gap-2 py-1"
            >
              <CategoryIdentity category={child} />
              <CategoryMenu
                category={child}
                {...actions}
                onAddChild={undefined}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CategoryIdentity({
  category,
  isRoot = false,
}: {
  category: Category;
  isRoot?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`flex min-w-0 items-center gap-3 ${category.isArchived ? "opacity-60" : ""}`}
    >
      <div
        className={`flex shrink-0 items-center justify-center rounded-lg bg-primary-soft ${
          isRoot ? "size-10" : "size-9"
        }`}
      >
        <DynamicIcon
          name={category.icon || "Tag"}
          size={isRoot ? 18 : 16}
          color="rgb(var(--primary))"
        />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="min-w-0 break-words text-sm font-semibold text-ink">
            {category.name}
          </h4>

          {category.isFallback && (
            <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-muted">
              {t.common.other}
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className={`text-sm font-medium   text-muted`}
          >
            {isExpenseCategory(category.type) ? t.common.expense : t.common.income}
          </span>

          {isExpenseCategory(category.type) && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold   ${getSpendingPriorityClass(
                category.spendingPriority,
              )}`}
            >
              {getSpendingPriorityLabel(category.spendingPriority)}
            </span>
          )}

          {category.isArchived && (
            <span className="text-sm font-medium text-muted">
              {t.category.archived}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyCategoryState({ includeArchived }: { includeArchived: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="col-span-full flex flex-col items-center gap-4 py-14 text-center">
      <div
        className="flex h-20 w-20 items-center justify-center rounded-full border border-line bg-subtle text-muted"
      >
        <DynamicIcon name="Tag" size={38} color="currentColor" />
      </div>

      <div>
        <p className="text-sm font-semibold text-ink">
          {includeArchived
            ? t.category.noCategoriesFound
            : t.category.noActiveCategoriesFound}
        </p>

        <p className="mt-1 text-sm font-medium text-muted">
          {includeArchived
            ? t.category.tryAnotherSearchOrAddA
            : t.category.showArchivedCategoriesOrAddA}
        </p>
      </div>
    </div>
  );
}
