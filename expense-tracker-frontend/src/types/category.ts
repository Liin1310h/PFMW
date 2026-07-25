import type { SpendingPriority as SpendingPriorityValue } from "./enum";

export type CategoryType = 1 | 2;

export interface Category {
  id: number;
  name: string;
  type: CategoryType;

  parentCategoryId: number | null;

  icon: string;
  color: string;
  description?: string | null;

  isFallback: boolean;
  isArchived: boolean;

  createdAt?: string;
  updatedAt?: string | null;
  spendingPriority: SpendingPriorityValue;
}

export interface CategoryTemplate {
  id: number;
  code: string;
  name: string;
  type: CategoryType;

  parentTemplateId: number | null;

  icon: string;
  color: string;
  description?: string | null;

  isFallback: boolean;
  isActive: boolean;
  sortOrder: number;

  createdAt?: string;
  updatedAt?: string | null;
  spendingPriority: SpendingPriorityValue;
  children: CategoryTemplate[];
}

export interface CreateCategoryRequest {
  name: string;
  type: CategoryType;

  parentCategoryId: number | null;

  icon: string;
  color: string;
  description?: string | null;
  spendingPriority: SpendingPriorityValue;
}

export interface UpdateCategoryRequest {
  name: string;
  icon: string;
  color: string;
  description?: string | null;
  spendingPriority: SpendingPriorityValue;
}

export interface CategoryTreeNode extends Category {
  children: CategoryTreeNode[];
}

export interface CategoryOption {
  id: number;
  name: string;
  type: CategoryType;

  parentCategoryId: number | null;

  icon: string;
  color: string;

  isFallback: boolean;
  isArchived: boolean;

  children?: CategoryOption[];
}
export interface InitializeCategoriesRequest {
  templateIds: number[];
}
export interface CategoryChildRequest {
  name: string;
  icon?: string | null;
  color?: string | null;
  description?: string | null;
  sortOrder?: number;
  spendingPriority: SpendingPriorityValue;
}

export interface AddCategoryChildrenRequest {
  children: CategoryChildRequest[];
  moveExistingTransactionsToChildName?: string | null;
}
