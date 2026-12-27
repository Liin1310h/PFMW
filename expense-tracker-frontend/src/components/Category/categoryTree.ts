import { getT } from "../../utils/i18n";
import type { Category } from "../../types/category";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

export interface CategoryNode extends Category {
  children: CategoryNode[];
}

export function buildCategoryTree(categories: Category[]): CategoryNode[] {
  const categoryMap = new Map<number, CategoryNode>();

  categories.forEach((category) => {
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

  const sortCategories = (items: CategoryNode[]) => {
    items.sort((first, second) => {
      if (first.isFallback !== second.isFallback) {
        return first.isFallback ? 1 : -1;
      }

      return first.name.localeCompare(second.name, "vi");
    });

    items.forEach((item) => {
      sortCategories(item.children);
    });
  };

  sortCategories(roots);

  return roots;
}

export function filterCategoryTree(
  categories: CategoryNode[],
  searchTerm: string,
): CategoryNode[] {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("vi");

  if (!normalizedSearch) {
    return categories;
  }

  return categories.flatMap((category) => {
    const filteredChildren = filterCategoryTree(
      category.children,
      normalizedSearch,
    );

    const matches =
      category.name.toLocaleLowerCase("vi").includes(normalizedSearch) ||
      category.description?.toLocaleLowerCase("vi").includes(normalizedSearch);

    if (!matches && filteredChildren.length === 0) {
      return [];
    }

    return [
      {
        ...category,
        children: matches ? category.children : filteredChildren,
      },
    ];
  });
}

export function isExpenseCategory(type: Category["type"]): boolean {
  return type === 1;
}

export function getSpendingPriorityLabel(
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

export function getSpendingPriorityClass(
  value?: SpendingPriorityValue | null,
): string {
  switch (value ?? SpendingPriority.Essential) {
    case SpendingPriority.Mandatory:
      return "bg-primary-soft text-primary";

    case SpendingPriority.Flexible:
      return "bg-primary-soft text-muted";

    case SpendingPriority.Discretionary:
      return "bg-subtle text-muted";

    case SpendingPriority.Essential:
    default:
      return "bg-primary-soft text-muted";
  }
}
