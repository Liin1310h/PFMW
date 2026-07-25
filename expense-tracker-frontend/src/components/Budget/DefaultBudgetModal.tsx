import { useEffect, useMemo, useState, type ReactNode } from "react";

import { ChevronDown, ChevronRight, LayoutGrid, Target, X } from "lucide-react";

import toast from "react-hot-toast";

import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";

import {
  formatInputByCurrency,
  parseInputToNumber,
} from "../../utils/currencyFormatter";

import type { Category } from "../../types/category";

import type {
  CreateDefaultBudgetRequest,
  DefaultBudgetDto,
} from "../../types/budget";

import { getDefaultBudgets } from "../../services/defaultBudgetService";

interface CategoryNode extends Category {
  children: Category[];
}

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

  const categoryTree = useMemo<CategoryNode[]>(() => {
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
  }, [categories]);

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

          nextAmounts[budget.userCategoryId] = formatInputByCurrency(
            amount.toString(),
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
          toast.error("Không thể tải ngân sách mặc định đã thiết lập.");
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
          `Tổng ngân sách con của "${parent.name}" không được vượt quá ngân sách cha.`,
        );

        return false;
      }
    }

    return true;
  };

  const handleSave = async () => {
    if (!effectiveFromMonth) {
      toast.error("Vui lòng chọn tháng bắt đầu.");

      return;
    }

    if (effectiveToMonth && effectiveToMonth < effectiveFromMonth) {
      toast.error("Tháng kết thúc không được trước tháng bắt đầu.");

      return;
    }

    if (!validateParentAllocations()) {
      return;
    }

    const requests = buildRequests();

    if (requests.length === 0) {
      toast.error("Vui lòng nhập ít nhất một ngân sách.");

      return;
    }

    setSubmitting(true);

    try {
      await onSave(requests);

      toast.success("Đã lưu ngân sách mặc định.");

      onClose();
    } catch (error) {
      console.error("Save default budgets error:", error);

      toast.error("Không thể lưu ngân sách mặc định.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 animate-in fade-in bg-[#FFF4D8]/85 dark:bg-[#1F2E24]/75 backdrop-blur-md duration-300"
        onClick={() => {
          if (!submitting) {
            onClose();
          }
        }}
      />

      {/* Modal */}
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden
        rounded-[2.5rem]
        border border-[#D6B56D]/50
        bg-[#FFF9E8]
        shadow-[0_30px_90px_rgba(0,0,0,0.38)]
        animate-in zoom-in-95 duration-200
        dark:border-[#F4E7C5]/10
        dark:bg-[#263B2B]"
      >
        <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#D6B56D]/22 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/16 blur-3xl" />

        <div className="pointer-events-none absolute inset-0 opacity-[0.06] bg-[radial-gradient(circle_at_1px_1px,#263B2B_1px,transparent_0)] [background-size:16px_16px]" />

        {/* Header */}
        <div
          className="relative z-10 flex items-center justify-between
          border-b border-[#D6B56D]/35
          bg-[#F4E7C5]/55 p-4
          dark:border-[#F4E7C5]/10
          dark:bg-[#F4E7C5]/10"
        >
          <div className="flex items-center gap-3">
            <div
              className="rounded-2xl bg-[#C86B3C] p-2.5
              text-[#FFF4D8]
              shadow-[0_10px_24px_rgba(200,107,60,0.28)]"
            >
              <Target size={20} />
            </div>

            <h2 className="text-lg font-black uppercase tracking-tight text-[#263B2B] dark:text-[#F4E7C5]">
              Ngân sách mặc định
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex h-10 w-10 items-center justify-center
            rounded-2xl
            bg-[#F4E7C5]/70
            text-[#263B2B]
            transition-all
            hover:bg-[#C86B3C]
            hover:text-[#FFF4D8]
            active:scale-95
            disabled:opacity-50
            dark:bg-[#F4E7C5]/10
            dark:text-[#F4E7C5]"
          >
            <X size={20} />
          </button>
        </div>

        {/* Config */}
        <div
          className="relative z-10 grid grid-cols-1 gap-4
          border-b border-[#D6B56D]/35
          p-5
          dark:border-[#F4E7C5]/10
          md:grid-cols-2"
        >
          <Field label="Hiệu lực từ">
            <input
              type="month"
              lang="vi-VN"
              value={effectiveFromMonth}
              onChange={(event) => setEffectiveFromMonth(event.target.value)}
              className={inputClass}
            />
          </Field>

          <Field label="Hiệu lực đến">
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
            <div className="py-16 text-center text-sm font-bold text-[#7A6F45] animate-pulse dark:text-[#F4E7C5]/50">
              Đang tải ngân sách mặc định...
            </div>
          ) : categoryTree.length === 0 ? (
            <div className="py-16 text-center text-sm font-bold text-[#7A6F45] dark:text-[#F4E7C5]/50">
              Chưa có danh mục chi tiêu.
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
                  ? formatInputByCurrency(childrenTotal.toString(), currency)
                  : "";

              return (
                <section
                  key={parent.id}
                  className="overflow-hidden rounded-[2rem]
                  border border-[#D6B56D]/40
                  bg-[#FFF9E8]/85
                  dark:border-[#F4E7C5]/10
                  dark:bg-[#F4E7C5]/5"
                >
                  {/* Parent */}
                  <div className="flex items-center p-4">
                    <button
                      type="button"
                      onClick={() => toggleParent(parent.id)}
                      disabled={parent.children.length === 0}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#7A6F45] disabled:opacity-30"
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

                    <div className="ml-auto w-44">
                      <AmountInput
                        value={displayedParentAmount}
                        currency={currency}
                        placeholder="0"
                        onChange={(value) =>
                          handleParentAmountChange(parent, value)
                        }
                      />

                      {manualParent && hasChildBudgets ? (
                        <p className="mt-1 text-right text-[9px] font-black uppercase text-[#6F8F72]">
                          Tổng đã phân bổ:{" "}
                          {formatInputByCurrency(
                            childrenTotal.toString(),
                            currency,
                          )}{" "}
                          {currency}
                        </p>
                      ) : allChildrenAllocated ? (
                        <p className="mt-1 text-right text-[9px] font-black uppercase text-[#6F8F72]">
                          Cộng từ tất cả danh mục con
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* Children */}
                  {expanded && parent.children.length > 0 && (
                    <div
                      className="space-y-2 border-t
                        border-[#D6B56D]/25
                        bg-[#F4E7C5]/25
                        px-4 py-3
                        dark:border-[#F4E7C5]/10
                        dark:bg-[#F4E7C5]/5"
                    >
                      <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-[#7A6F45] dark:text-[#D6B56D]">
                        Phân bổ theo danh mục con
                      </p>

                      {parent.children.map((child) => (
                        <div
                          key={child.id}
                          className="flex items-center gap-3
                              rounded-2xl
                              border border-[#D6B56D]/25
                              bg-[#FFF9E8]/70
                              px-3 py-3
                              dark:border-[#F4E7C5]/10
                              dark:bg-[#263B2B]/40"
                        >
                          <div className="flex-1">
                            <CategoryIdentity category={child} small />
                          </div>

                          <div className="w-40">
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

                      <p className="px-3 pt-1 text-[10px] font-semibold text-[#7A6F45]/70 dark:text-[#F4E7C5]/45">
                        Danh mục con không được nhập ngân sách sẽ sử dụng cảnh
                        báo theo ngân sách tổng của danh mục cha.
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
          className="relative z-10 flex flex-col-reverse gap-3
          border-t border-[#D6B56D]/35
          bg-[#F4E7C5]/40
          p-5
          dark:border-[#F4E7C5]/10
          dark:bg-[#F4E7C5]/5
          sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-xs font-bold text-[#6F8F72] dark:text-[#D6B56D]">
            Đã thiết lập{" "}
            <strong className="text-[#C86B3C]">{selectedBudgetCount}</strong>{" "}
            ngân sách
          </p>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-2xl
              bg-[#F4E7C5]/75
              px-6 py-3.5
              text-xs font-black uppercase
              text-[#7A6F45]
              transition-all
              active:scale-95
              disabled:opacity-50
              dark:bg-[#F4E7C5]/10"
            >
              {t.common.cancel}
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={
                loadingDefaults || submitting || selectedBudgetCount === 0
              }
              className="rounded-2xl
              bg-[#C86B3C]
              px-8 py-3.5
              text-xs font-black uppercase
              text-[#FFF4D8]
              shadow-[0_18px_45px_rgba(200,107,60,0.24)]
              transition-all
              hover:bg-[#9F4D2E]
              active:scale-95
              disabled:cursor-not-allowed
              disabled:opacity-50"
            >
              {submitting ? "Đang lưu..." : "Lưu ngân sách"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function getActiveDefaultBudgets(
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

function isAggregateParentBudget(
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

function CategoryIdentity({
  category,
  small = false,
}: {
  category: Category;
  small?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center rounded-2xl text-white ${
          small ? "h-9 w-9" : "h-11 w-11"
        }`}
        style={{
          backgroundColor: category.color || "#6F8F72",
        }}
      >
        <LayoutGrid size={small ? 15 : 18} />
      </div>

      <div className="min-w-0">
        <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
          {category.name}
        </p>

        {category.isFallback && (
          <span className="text-[8px] font-black uppercase text-[#9F7A2F]">
            Danh mục khác
          </span>
        )}
      </div>
    </div>
  );
}

function AmountInput({
  value,
  currency,
  placeholder,
  disabled = false,
  onChange,
}: {
  value: string;
  currency: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex gap-1 items-center">
      <input
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode="decimal"
        className="w-full rounded-xl
        border border-[#D6B56D]/40
        bg-[#FFF9E8]
        py-2.5 pl-9 pr-3
        text-right text-sm font-black
        text-[#263B2B]
        outline-none
        focus:ring-2 focus:ring-[#C86B3C]/25
        disabled:cursor-not-allowed
        disabled:bg-[#6F8F72]/10
        disabled:text-[#6F8F72]
        dark:border-[#F4E7C5]/10
        dark:bg-[#263B2B]/60
        dark:text-[#F4E7C5]"
      />

      <span className="mt-1 block text-right text-[8px] font-black uppercase text-[#7A6F45]/65">
        {currency}
      </span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[10px] font-black uppercase tracking-wider text-[#6F8F72] dark:text-[#D6B56D]">
        {label}
      </span>

      {children}
    </label>
  );
}

const inputClass = `
  w-full rounded-2xl
  border border-[#D6B56D]/40
  bg-[#FFF9E8]
  px-4 py-3
  text-sm font-bold
  text-[#263B2B]
  outline-none
  focus:ring-2 focus:ring-[#C86B3C]/25
  dark:border-[#F4E7C5]/10
  dark:bg-[#263B2B]/70
  dark:text-[#F4E7C5]
`;
