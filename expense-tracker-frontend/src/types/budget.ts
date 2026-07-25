export interface ChildBudgetAllocation {
  userCategoryId: number;
  amount: number;
}

/**
 * Dữ liệu ngân sách tháng mà giao diện thực sự sử dụng.
 */
export interface BudgetDto {
  id: number;

  userCategoryId: number;
  parentCategoryId: number | null;

  categoryName: string;
  categoryIcon: string;
  categoryColor: string;

  month: string;

  amount: number;
  spent: number;
  remaining: number;
  percentage: number;

  currency: string;

  /**
   * Ngân sách con được tự động nhận phần còn lại
   * từ ngân sách cha.
   */
  isAutoAllocated: boolean;

  /**
   * Backend quyết định quyền thao tác.
   * Frontend không cần tự phân tích AggregationMode.
   */
  canEdit: boolean;
  canDelete: boolean;
}

export interface UpsertBudgetRequest {
  userCategoryId: number;
  amount: number;
  currency: string;
  month: string;

  /**
   * Chỉ sử dụng khi userCategoryId là danh mục cha.
   *
   * undefined:
   * giữ nguyên phân bổ con hiện tại.
   *
   * []:
   * xóa toàn bộ phân bổ con.
   *
   * Có dữ liệu:
   * thay thế phân bổ hiện tại.
   */
  childAllocations?: ChildBudgetAllocation[] | null;
}

export interface BudgetModalData {
  id?: number;

  userCategoryId: number;
  amount: number;
  currency: string;

  childAllocations?: ChildBudgetAllocation[];
}

export type BudgetStatus = "no-budget" | "safe" | "warning" | "danger";

export interface BudgetRow {
  budgetId?: number;

  userCategoryId: number;
  parentCategoryId: number | null;

  categoryName: string;
  categoryIcon: string;
  categoryColor: string;

  amount: number;
  originalAmount: number;

  spent: number;
  remaining: number;
  percent: number;

  currency: string;
  status: BudgetStatus;

  isAutoAllocated: boolean;
  canEdit: boolean;
  canDelete: boolean;
}
export interface DefaultBudgetDto {
  id: number;

  userCategoryId: number;
  parentCategoryId: number | null;

  categoryName: string;
  categoryIcon: string;
  categoryColor: string;

  amount: number;
  currency: string;

  effectiveFromMonth: string;
  effectiveToMonth: string | null;

  /**
   * Chỉ dùng để hiển thị nhãn:
   * "Tự động nhận phần còn lại".
   */
  isAutoAllocated: boolean;

  canEdit: boolean;
  canDelete: boolean;
}

export interface CreateDefaultBudgetRequest {
  userCategoryId: number;
  amount: number;
  currency: string;

  effectiveFromMonth: string;
  effectiveToMonth?: string | null;

  childAllocations?: ChildBudgetAllocation[] | null;
}

export interface UpdateDefaultBudgetRequest {
  amount: number;
  currency: string;

  effectiveToMonth?: string | null;

  childAllocations?: ChildBudgetAllocation[] | null;
}
