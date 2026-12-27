import type { DefaultBudgetDto } from "../../types/budget";
import type { Category } from "../../types/category";

export interface CategoryNode extends Category {
  children: Category[];
}

export function getActiveDefaultBudgets(
  budgets: DefaultBudgetDto[],
  month: string,
): DefaultBudgetDto[] {
  const latestByCategoryId = new Map<number, DefaultBudgetDto>();

  budgets
    .filter((budget) => {
      const startsOnOrBeforeMonth = budget.effectiveFromMonth <= month;

      const hasNotExpired =
        !budget.effectiveToMonth || budget.effectiveToMonth >= month;

      return startsOnOrBeforeMonth && hasNotExpired;
    })
    .forEach((budget) => {
      const current = latestByCategoryId.get(budget.userCategoryId);

      if (!current || budget.effectiveFromMonth > current.effectiveFromMonth) {
        latestByCategoryId.set(budget.userCategoryId, budget);
      }
    });

  return Array.from(latestByCategoryId.values());
}

export function isAggregateParentBudget(
  budget: DefaultBudgetDto,
  parent: CategoryNode,
): boolean {
  if (parent.children.length === 0) {
    return false;
  }

  /*
   * DTO ưu tiên cung cấp isGroupTotal.
   * canEdit = false là phương án tương thích với DTO hiện tại,
   * vì cha tổng hợp tự động không được chỉnh trực tiếp.
   */
  const groupTotalFlag = (
    budget as DefaultBudgetDto & {
      isGroupTotal?: boolean;
    }
  ).isGroupTotal;

  return groupTotalFlag === true || budget.canEdit === false;
}

export const inputClass = `
  w-full rounded-lg
  border border-line
  bg-surface
  px-4 py-3
  text-sm font-medium
  text-ink
  outline-none
  focus:ring-2 focus:ring-primary/30
  
  
  
`;

/** Cây danh mục chi tiêu đang hoạt động, tối đa hai cấp. */
export function buildExpenseCategoryTree(
  categories: Category[],
): CategoryNode[] {
  const expenseCategories = categories.filter(
    (category) => category.type === 1 && !category.isArchived,
  );

  const categoryMap = new Map<number, CategoryNode>();

  expenseCategories.forEach((category) => {
    categoryMap.set(category.id, {
      ...category,
      children: [],
    });
  });

  const roots: CategoryNode[] = [];

  categoryMap.forEach((category) => {
    if (
      category.parentCategoryId !== null &&
      categoryMap.has(category.parentCategoryId)
    ) {
      categoryMap.get(category.parentCategoryId)!.children.push(category);

      return;
    }

    roots.push(category);
  });

  const sortItems = (items: CategoryNode[]) => {
    items.sort((first, second) => {
      if (first.isFallback !== second.isFallback) {
        return first.isFallback ? 1 : -1;
      }

      return first.name.localeCompare(second.name, "vi");
    });

    items.forEach((item) => {
      item.children.sort((first, second) => {
        if (first.isFallback !== second.isFallback) {
          return first.isFallback ? 1 : -1;
        }

        return first.name.localeCompare(second.name, "vi");
      });
    });
  };

  sortItems(roots);

  return roots;
}
