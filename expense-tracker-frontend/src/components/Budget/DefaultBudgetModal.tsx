import { fillText, getT } from "../../utils/i18n";
import { useEffect, useMemo, useState } from "react";

import { ChevronDown, ChevronRight, LayoutGrid, Target, X } from "lucide-react";

import toast from "react-hot-toast";

import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";

import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";

import type { Category } from "../../types/category";

import type {
  CreateDefaultBudgetRequest,
} from "../../types/budget";

import { getDefaultBudgets } from "../../services/defaultBudgetService";
import { AmountInput, CategoryIdentity, Field } from "./DefaultBudgetFields";
import {
  buildExpenseCategoryTree,
  getActiveDefaultBudgets,
  inputClass,
  isAggregateParentBudget,
  type CategoryNode,
} from "./defaultBudgetHelpers";
import ModalPortal from "../Base/ModalPortal";

interface Props {
  isOpen: boolean;

  categories: Category[];

  defaultMonth: string;

  onClose: () => void;

  onSave: (requests: CreateDefaultBudgetRequest[]) => Promise<void>;
}

export default function DefaultBudgetModal({
  isOpen,
  categories,
  defaultMonth,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();

  const { currency: defaultCurrency } = useSettings();

  const [amountByCategoryId, setAmountByCategoryId] = useState<
    Record<number, string>
  >({});

  const [currency, setCurrency] = useState(defaultCurrency || "VND");

  const [effectiveFromMonth, setEffectiveFromMonth] = useState(defaultMonth);

  const [effectiveToMonth, setEffectiveToMonth] = useState("");

  const [expandedParentIds, setExpandedParentIds] = useState<Set<number>>(
    () => new Set(),
  );

  /*
   * Chỉ các danh mục cha trong tập này mới được coi là
   * ngân sách cha do người dùng nhập thủ công.
   *
   * Nếu không thuộc tập này, cha chỉ được hiển thị tổng tự động
   * khi toàn bộ danh mục con đã có ngân sách.
   */
  const [manualParentIds, setManualParentIds] = useState<Set<number>>(
    () => new Set(),
  );

  /*
   * Các khoản con do hệ thống tự phân bổ được hiển thị bình thường,
   * nhưng không gửi lại như phân bổ thủ công nếu người dùng chưa sửa.
   */
  const [autoAllocatedChildIds, setAutoAllocatedChildIds] = useState<
    Set<number>
  >(() => new Set());

  const [loadingDefaults, setLoadingDefaults] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const categoryTree = useMemo(
    () => buildExpenseCategoryTree(categories),
    [categories],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let cancelled = false;

    const loadExistingDefaultBudgets = async () => {
      setLoadingDefaults(true);

      setAmountByCategoryId({});
      setManualParentIds(new Set());
      setAutoAllocatedChildIds(new Set());

      setCurrency(defaultCurrency || "VND");
      setEffectiveFromMonth(defaultMonth);
      setEffectiveToMonth("");

      setExpandedParentIds(
        new Set(categoryTree.map((category) => category.id)),
      );

      try {
        const data = await getDefaultBudgets();

        if (cancelled) {
          return;
        }

        const activeBudgets = getActiveDefaultBudgets(
          Array.isArray(data) ? data : [],
          defaultMonth,
        );

        if (activeBudgets.length === 0) {
          return;
        }

        /*
         * Modal hiện dùng chung một loại tiền cho toàn bộ biểu mẫu.
         * Các ngân sách còn hiệu lực thường được tạo cùng một loại tiền.
         */
        const loadedCurrency =
          activeBudgets[0]?.currency || defaultCurrency || "VND";

        const nextAmounts: Record<number, string> = {};

        activeBudgets.forEach((budget) => {
          const amount = Number(budget.amount);

          if (amount <= 0) {
            return;
          }

          nextAmounts[budget.userCategoryId] = formatNumberForInput(
            amount,
            loadedCurrency,
          );
        });

        const nextManualParentIds = new Set<number>();

        const nextAutoAllocatedChildIds = new Set<number>(
          activeBudgets
            .filter(
              (budget) =>
                budget.parentCategoryId !== null &&
                budget.isAutoAllocated === true,
            )
            .map((budget) => budget.userCategoryId),
        );

        categoryTree.forEach((parent) => {
          const parentBudget = activeBudgets.find(
            (budget) => budget.userCategoryId === parent.id,
          );

          if (!parentBudget || Number(parentBudget.amount) <= 0) {
            return;
          }

          /*
           * Cha tổng hợp tự động từ các con không được đánh dấu là
           * cha nhập thủ công. Các cha còn lại giữ đúng giá trị đã lưu.
           */
          if (!isAggregateParentBudget(parentBudget, parent)) {
            nextManualParentIds.add(parent.id);
          }
        });

        setCurrency(loadedCurrency);
        setAmountByCategoryId(nextAmounts);
        setManualParentIds(nextManualParentIds);
        setAutoAllocatedChildIds(nextAutoAllocatedChildIds);

        /*
         * Nếu các bản ghi đang hoạt động dùng cùng thời gian hiệu lực,
         * hiển thị lại khoảng thời gian đó để người dùng nhận biết
         * cấu hình hiện tại.
         */
        const firstBudget = activeBudgets[0];

        const sameEffectiveFrom = activeBudgets.every(
          (budget) =>
            budget.effectiveFromMonth === firstBudget.effectiveFromMonth,
        );

        const sameEffectiveTo = activeBudgets.every(
          (budget) =>
            (budget.effectiveToMonth ?? "") ===
            (firstBudget.effectiveToMonth ?? ""),
        );

        if (sameEffectiveFrom) {
          setEffectiveFromMonth(firstBudget.effectiveFromMonth);
        }

        if (sameEffectiveTo) {
          setEffectiveToMonth(firstBudget.effectiveToMonth ?? "");
        }
      } catch (error) {
        console.error("Load default budgets error:", error);

        if (!cancelled) {
          toast.error(getT().budget.couldNotLoadYourDefaultBudgets);
        }
      } finally {
        if (!cancelled) {
          setLoadingDefaults(false);
        }
      }
    };

    void loadExistingDefaultBudgets();

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultMonth, defaultCurrency, categoryTree]);

  const getAmount = (categoryId: number): number => {
    return parseInputToNumber(amountByCategoryId[categoryId] ?? "", currency);
  };

  const getChildrenTotal = (parent: CategoryNode): number => {
    return parent.children.reduce(
      (total, child) => total + getAmount(child.id),
      0,
    );
  };

  const getAllocatedChildrenCount = (parent: CategoryNode): number => {
    return parent.children.filter((child) => getAmount(child.id) > 0).length;
  };

  const hasAllocatedChildren = (parent: CategoryNode): boolean => {
    return getAllocatedChildrenCount(parent) > 0;
  };

  const hasAllChildrenAllocated = (parent: CategoryNode): boolean => {
    return (
      parent.children.length > 0 &&
      getAllocatedChildrenCount(parent) === parent.children.length
    );
  };

  const isManualParent = (parentId: number): boolean => {
    return manualParentIds.has(parentId) && getAmount(parentId) > 0;
  };

  const selectedBudgetCount = useMemo(() => {
    return categoryTree.reduce((count, parent) => {
      const selectedChildren = getAllocatedChildrenCount(parent);

      if (isManualParent(parent.id)) {
        return count + 1 + selectedChildren;
      }

      return count + selectedChildren;
    }, 0);
  }, [categoryTree, amountByCategoryId, currency, manualParentIds]);

  const handleParentAmountChange = (parent: CategoryNode, value: string) => {
    const formattedValue = formatInputByCurrency(value, currency);

    setAmountByCategoryId((current) => ({
      ...current,
      [parent.id]: formattedValue,
    }));

    const numericValue = parseInputToNumber(formattedValue, currency);

    setManualParentIds((current) => {
      const next = new Set(current);

      if (numericValue > 0) {
        next.add(parent.id);
      } else {
        next.delete(parent.id);
      }

      return next;
    });
  };

  const handleChildAmountChange = (
    _parent: CategoryNode,
    childId: number,
    value: string,
  ) => {
    const formattedValue = formatInputByCurrency(value, currency);

    /*
     * Nhập ngân sách con không được xóa hoặc thay đổi
     * ngân sách cha đã nhập thủ công.
     */
    setAmountByCategoryId((current) => ({
      ...current,
      [childId]: formattedValue,
    }));

    setAutoAllocatedChildIds((current) => {
      if (!current.has(childId)) {
        return current;
      }

      const next = new Set(current);
      next.delete(childId);

      return next;
    });
  };

  const toggleParent = (parentId: number) => {
    setExpandedParentIds((current) => {
      const next = new Set(current);

      if (next.has(parentId)) {
        next.delete(parentId);
      } else {
        next.add(parentId);
      }

      return next;
    });
  };

  const buildRequests = (): CreateDefaultBudgetRequest[] => {
    const requests: CreateDefaultBudgetRequest[] = [];

    categoryTree.forEach((parent) => {
      const childAllocations = parent.children
        .map((child) => ({
          userCategoryId: child.id,
          amount: getAmount(child.id),
        }))
        .filter(
          (item) =>
            item.amount > 0 && !autoAllocatedChildIds.has(item.userCategoryId),
        );

      const parentAmount = getAmount(parent.id);

      /*
       * Trường hợp 1: người dùng nhập ngân sách cha.
       *
       * Cha giữ nguyên giá trị đã nhập. Các ngân sách con được gửi
       * kèm theo để backend áp dụng quy tắc phân bổ phần còn lại.
       */
      if (isManualParent(parent.id) && parentAmount > 0) {
        requests.push({
          userCategoryId: parent.id,
          amount: parentAmount,
          currency,
          effectiveFromMonth,
          effectiveToMonth: effectiveToMonth || null,
          childAllocations:
            parent.children.length > 0 ? childAllocations : undefined,
        });

        return;
      }

      /*
       * Trường hợp 2: người dùng chỉ nhập ngân sách con.
       *
       * Chỉ gửi các danh mục con. Backend chỉ tự tạo cha bằng tổng con
       * khi toàn bộ danh mục con đang hoạt động đã có ngân sách.
       */
      childAllocations.forEach((childAllocation) => {
        requests.push({
          userCategoryId: childAllocation.userCategoryId,
          amount: childAllocation.amount,
          currency,
          effectiveFromMonth,
          effectiveToMonth: effectiveToMonth || null,
        });
      });
    });

    return requests;
  };

  const validateParentAllocations = (): boolean => {
    for (const parent of categoryTree) {
      if (!isManualParent(parent.id)) {
        continue;
      }

      const parentAmount = getAmount(parent.id);
      const childrenTotal = getChildrenTotal(parent);

      if (childrenTotal > parentAmount) {
        toast.error(
          fillText(t.budget.theSubcategoryBudgetsOfCannotAdd, parent.name),
        );

        return false;
      }
    }

    return true;
  };

  const handleSave = async () => {
    if (!effectiveFromMonth) {
      toast.error(t.budget.chooseAStartMonth);

      return;
    }

    if (effectiveToMonth && effectiveToMonth < effectiveFromMonth) {
      toast.error(t.budget.theEndMonthCannotBeBefore);

      return;
    }

    if (!validateParentAllocations()) {
      return;
    }

    const requests = buildRequests();

    if (requests.length === 0) {
      toast.error(t.budget.enterAtLeastOneBudget);

      return;
    }

    setSubmitting(true);

    try {
      await onSave(requests);

      toast.success(t.budget.defaultBudgetsSaved);

      onClose();
    } catch (error) {
      console.error("Save default budgets error:", error);

      toast.error(t.budget.couldNotSaveTheDefaultBudgets);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal onClose={submitting ? undefined : onClose}>
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-scrim duration-300"
        onClick={() => {
          if (!submitting) {
            onClose();
          }
        }}
      />

      {/* Modal */}
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay duration-200"
      >



        {/* Header */}
        <div
          className="relative z-10 flex items-center justify-between border-b border-line bg-subtle p-4"
        >
          <div className="flex items-center gap-3">
            <div
              className="rounded-lg bg-primary p-2.5 text-on-primary"
            >
              <Target size={20} />
            </div>

            <h2 className="text-lg font-semibold tracking-tight text-ink">
              {t.budget.defaultBudgets}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink transition-all hover:bg-subtle hover:text-ink disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        {/* Config */}
        <div
          className="relative z-10 grid grid-cols-1 gap-4 border-b border-line p-5 md:grid-cols-2"
        >
          <Field label={t.budget.validFrom}>
            <input
              type="month"
              lang="vi-VN"
              value={effectiveFromMonth}
              onChange={(event) => setEffectiveFromMonth(event.target.value)}
              className={inputClass}
            />
          </Field>

          <Field label={t.budget.validUntil}>
            <input
              type="month"
              lang="vi-VN"
              value={effectiveToMonth}
              min={effectiveFromMonth}
              onChange={(event) => setEffectiveToMonth(event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        {/* Category list */}
        <div className="relative z-10 flex-1 space-y-4 overflow-y-auto p-5 custom-scrollbar">
          {loadingDefaults ? (
            <div className="py-16 text-center text-sm font-medium text-muted animate-pulse">
              {t.budget.loadingDefaultBudgets}
            </div>
          ) : categoryTree.length === 0 ? (
            <div className="py-16 text-center text-sm font-medium text-muted">
              {t.budget.noExpenseCategoriesYet}
            </div>
          ) : (
            categoryTree.map((parent) => {
              const expanded = expandedParentIds.has(parent.id);

              const childrenTotal = getChildrenTotal(parent);

              const hasChildBudgets = hasAllocatedChildren(parent);

              const allChildrenAllocated = hasAllChildrenAllocated(parent);

              const manualParent = isManualParent(parent.id);

              /*
               * Cha chỉ hiện tổng tự động khi toàn bộ con đã được nhập
               * và người dùng chưa nhập cha thủ công.
               */
              const displayedParentAmount = manualParent
                ? (amountByCategoryId[parent.id] ?? "")
                : allChildrenAllocated
                  ? formatNumberForInput(childrenTotal, currency)
                  : "";

              return (
                <section
                  key={parent.id}
                  className="overflow-hidden rounded-xl border border-line bg-surface"
                >
                  {/* Parent */}
                  <div className="flex flex-wrap items-center gap-y-3 p-4">
                    <button
                      type="button"
                      onClick={() => toggleParent(parent.id)}
                      disabled={parent.children.length === 0}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted disabled:opacity-30"
                    >
                      {parent.children.length > 0 ? (
                        expanded ? (
                          <ChevronDown size={18} />
                        ) : (
                          <ChevronRight size={18} />
                        )
                      ) : (
                        <LayoutGrid size={16} />
                      )}
                    </button>

                    <CategoryIdentity category={parent} />

                    <div className="w-full sm:ml-3 sm:w-44">
                      <AmountInput
                        value={displayedParentAmount}
                        currency={currency}
                        placeholder="0"
                        onChange={(value) =>
                          handleParentAmountChange(parent, value)
                        }
                      />

                      {manualParent && hasChildBudgets ? (
                        <p className="mt-1 text-right text-sm font-medium text-muted">
                          {t.budget.totalAllocated}{" "}
                          {formatNumberForInput(
                            childrenTotal,
                            currency,
                          )}{" "}
                          {currency}
                        </p>
                      ) : allChildrenAllocated ? (
                        <p className="mt-1 text-right text-sm font-medium text-muted">
                          {t.budget.sumOfAllSubcategories}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Children */}
                  {expanded && parent.children.length > 0 && (
                    <div
                      className="space-y-2 border-t border-line bg-subtle px-4 py-3"
                    >
                      <p className="mb-2 text-sm font-medium text-muted">
                        {t.budget.splitBySubcategory}
                      </p>

                      {parent.children.map((child) => (
                        <div
                          key={child.id}
                          className="flex flex-col gap-3 rounded-lg border border-line bg-surface px-3 py-3 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 sm:flex-1">
                            <CategoryIdentity category={child} small />
                          </div>

                          <div className="w-full sm:w-40">
                            <AmountInput
                              value={amountByCategoryId[child.id] ?? ""}
                              currency={currency}
                              placeholder="0"
                              onChange={(value) =>
                                handleChildAmountChange(parent, child.id, value)
                              }
                            />
                          </div>
                        </div>
                      ))}

                      <p className="px-3 pt-1 text-sm font-medium text-muted">
                        {t.budget.subcategoriesWithoutABudgetUseThe}
                      </p>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="relative z-10 flex flex-col-reverse gap-3 border-t border-line bg-subtle p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm font-medium text-muted">
            {t.budget.set}{" "}
            <strong className="text-primary">{selectedBudgetCount}</strong>{" "}
            {t.budget.budgets}
          </p>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg bg-subtle px-6 py-3.5 text-sm font-medium text-muted transition-all disabled:opacity-50"
            >
              {t.common.cancel}
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={
                loadingDefaults || submitting || selectedBudgetCount === 0
              }
              className="rounded-lg bg-primary px-8 py-3.5 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? t.quick.saving : t.budget.saveBudgets}
            </button>
          </div>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
