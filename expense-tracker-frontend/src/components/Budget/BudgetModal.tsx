import { useEffect, useMemo, useState, type ReactNode } from "react";
import ModalPortal from "../Base/ModalPortal";

import { ChevronDown, DollarSign, LayoutGrid, Target, X } from "lucide-react";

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
  BudgetModalData,
  ChildBudgetAllocation,
} from "../../types/budget";

interface Props {
  isOpen: boolean;

  categories: Category[];

  initialData?: BudgetModalData | null;

  onClose: () => void;

  onSave: (data: BudgetModalData) => Promise<void> | void;
}

interface CategoryGroup {
  parent: Category;
  children: Category[];
}

export default function BudgetModal({
  isOpen,
  categories,
  initialData,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();

  const { currency: defaultCurrency } = useSettings();

  const [userCategoryId, setUserCategoryId] = useState<number | "">("");

  const [amount, setAmount] = useState("");

  /*
   * Currency vẫn được gửi cho backend nhưng không cần hiển thị
   * trong modal. Ngân sách dùng loại tiền đang được chọn
   * trong cài đặt, hoặc loại tiền cũ khi chỉnh sửa.
   */
  const [currency, setCurrency] = useState(
    initialData?.currency || defaultCurrency || "VND",
  );

  const [childAmountByCategoryId, setChildAmountByCategoryId] = useState<
    Record<number, string>
  >({});

  const [showChildAllocations, setShowChildAllocations] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const expenseCategories = useMemo(
    () =>
      categories.filter(
        (category) => category.type === 1 && !category.isArchived,
      ),
    [categories],
  );

  const categoryGroups = useMemo<CategoryGroup[]>(() => {
    const roots = expenseCategories.filter(
      (category) => category.parentCategoryId === null,
    );

    const childrenByParent = new Map<number, Category[]>();

    expenseCategories
      .filter((category) => category.parentCategoryId !== null)
      .forEach((category) => {
        const parentId = category.parentCategoryId!;

        const children = childrenByParent.get(parentId) ?? [];

        children.push(category);

        childrenByParent.set(parentId, children);
      });

    return roots
      .map((parent) => ({
        parent,
        children: (childrenByParent.get(parent.id) ?? []).sort(
          (first, second) => first.name.localeCompare(second.name, "vi"),
        ),
      }))
      .sort((first, second) =>
        first.parent.name.localeCompare(second.parent.name, "vi"),
      );
  }, [expenseCategories]);

  const selectedCategory = useMemo(
    () =>
      expenseCategories.find(
        (category) => category.id === Number(userCategoryId),
      ) ?? null,
    [expenseCategories, userCategoryId],
  );

  const selectedChildren = useMemo(() => {
    if (!selectedCategory || selectedCategory.parentCategoryId !== null) {
      return [];
    }

    return expenseCategories
      .filter((category) => category.parentCategoryId === selectedCategory.id)
      .sort((first, second) => first.name.localeCompare(second.name, "vi"));
  }, [expenseCategories, selectedCategory]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const nextCurrency = initialData?.currency || defaultCurrency || "VND";

    setCurrency(nextCurrency);

    setUserCategoryId(initialData?.userCategoryId ?? "");

    setAmount(
      initialData?.amount
        ? formatNumberForInput(initialData.amount, nextCurrency)
        : "",
    );

    const nextChildAmounts: Record<number, string> = {};

    initialData?.childAllocations?.forEach((allocation) => {
      nextChildAmounts[allocation.userCategoryId] = formatNumberForInput(
        allocation.amount,
        nextCurrency,
      );
    });

    setChildAmountByCategoryId(nextChildAmounts);

    setShowChildAllocations(true);
    setSubmitting(false);
  }, [isOpen, initialData, defaultCurrency]);

  const childAllocations = useMemo<ChildBudgetAllocation[]>(
    () =>
      selectedChildren
        .map((child) => ({
          userCategoryId: child.id,

          amount: parseInputToNumber(
            childAmountByCategoryId[child.id] ?? "",
            currency,
          ),
        }))
        .filter((allocation) => allocation.amount > 0),
    [selectedChildren, childAmountByCategoryId, currency],
  );

  const childrenTotal = useMemo(
    () =>
      childAllocations.reduce(
        (total, allocation) => total + allocation.amount,
        0,
      ),
    [childAllocations],
  );

  const parentAmount = parseInputToNumber(amount, currency);

  const remainingAmount = Math.max(parentAmount - childrenTotal, 0);

  const handleCategoryChange = (value: string) => {
    const nextCategoryId = value ? Number(value) : "";

    setUserCategoryId(nextCategoryId);

    /*
     * Khi đổi sang danh mục khác lúc tạo mới,
     * không giữ lại phân bổ con của danh mục cũ.
     */
    if (!initialData) {
      setChildAmountByCategoryId({});
    }
  };

  const handleChildAmountChange = (childId: number, value: string) => {
    setChildAmountByCategoryId((current) => ({
      ...current,

      [childId]: formatInputByCurrency(value, currency),
    }));
  };

  const handleClose = () => {
    if (submitting) {
      return;
    }

    onClose();
  };

  const handleSave = async () => {
    if (!userCategoryId) {
      toast.error(t.error.errorCategory);

      return;
    }

    if (parentAmount <= 0) {
      toast.error(t.transaction.errorInput);

      return;
    }

    if (selectedChildren.length > 0 && childrenTotal > parentAmount) {
      toast.error(t.budget.subcategoryBudgetsCannotAddUpTo);

      return;
    }

    setSubmitting(true);

    try {
      await onSave({
        id: initialData?.id,

        userCategoryId: Number(userCategoryId),

        amount: parentAmount,

        currency,

        childAllocations:
          selectedChildren.length > 0 ? childAllocations : undefined,
      });
    } catch (error) {
      console.error("Save budget modal error:", error);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal onClose={handleClose}>
    <div className="absolute inset-0 z-[100] flex items-center justify-center overflow-hidden p-4">
      {/* Backdrop */}
      <button
        type="button"
        aria-label={t.common.close}
        className="absolute inset-0 cursor-default bg-scrim duration-300"
        onClick={handleClose}
      />

      {/* Modal */}
      <div
        className="relative flex max-h-[92%] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay duration-200"
      >


        {/* Header */}
        <div
          className="relative z-10 flex items-center justify-between border-b border-line bg-subtle p-5"
        >
          <div className="flex items-center gap-3">
            <div
              className="rounded-lg bg-primary p-2.5 text-on-primary"
            >
              <Target size={20} />
            </div>

            <h2 className="text-lg font-semibold tracking-tight text-ink">
              {initialData ? t.budget.editTitle : t.budget.addNew}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink transition-all hover:bg-subtle hover:text-ink disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 flex-1 space-y-5 overflow-y-auto p-6 custom-scrollbar">
          {/* Category */}
          <Field
            label={t.common.categories}
            icon={<LayoutGrid size={14} className="text-primary" />}
          >
            <select
              value={userCategoryId}
              disabled={Boolean(initialData) || submitting}
              onChange={(event) => handleCategoryChange(event.target.value)}
              className={inputClass}
            >
              <option value="">{t.common.select}</option>

              {categoryGroups.map(({ parent, children }) => (
                <optgroup key={parent.id} label={parent.name}>
                  <option value={parent.id}>{parent.name}</option>

                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      └ {child.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Field>

          {/* Amount */}
          <Field
            label={t.common.amount}
            icon={<DollarSign size={14} className="text-primary" />}
          >
            <div className="flex items-center gap-2">
              <input
                value={amount}
                onChange={(event) =>
                  setAmount(formatInputByCurrency(event.target.value, currency))
                }
                placeholder="0"
                inputMode="decimal"
                disabled={submitting}
                className={`${inputClass} text-right text-lg font-semibold`}
              />

              <span className="shrink-0 text-sm font-medium text-muted">
                {currency}
              </span>
            </div>
          </Field>

          {/* Child allocation */}
          {selectedChildren.length > 0 && (
            <section
              className="overflow-hidden rounded-xl border border-line bg-subtle"
            >
              <button
                type="button"
                onClick={() => setShowChildAllocations((current) => !current)}
                className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {t.budget.splitBetweenSubcategories}
                  </p>

                  <p className="mt-1 text-sm font-medium text-muted">
                    {t.budget.youDoNotHaveToFill}
                  </p>
                </div>

                <ChevronDown
                  size={17}
                  className={`shrink-0 text-muted transition-transform ${
                    showChildAllocations ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showChildAllocations && (
                <div className="space-y-2 border-t border-line p-4">
                  {selectedChildren.map((child) => (
                    <div
                      key={child.id}
                      className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">
                          {child.name}
                        </p>
                      </div>

                      <div className="flex w-44 items-center gap-1">
                        <input
                          value={childAmountByCategoryId[child.id] ?? ""}
                          onChange={(event) =>
                            handleChildAmountChange(
                              child.id,
                              event.target.value,
                            )
                          }
                          placeholder="0"
                          inputMode="decimal"
                          disabled={submitting}
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-right text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-primary/30"
                        />

                        <span className="text-sm font-medium text-muted">
                          {currency}
                        </span>
                      </div>
                    </div>
                  ))}

                  {childAllocations.length > 0 && (
                    <div className="flex items-center justify-between px-2 pt-2 text-sm font-medium">
                      <span className="text-muted">
                        {t.budget.notAllocatedYet}
                      </span>

                      <span className="text-muted">
                        {formatNumberForInput(
                          remainingAmount,
                          currency,
                        )}{" "}
                        {currency}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={submitting}
            className="w-full rounded-lg bg-primary py-4 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? t.quick.saving
              : initialData
                ? t.common.save
                : t.common.add}
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="ml-1 flex items-center gap-2 text-sm font-medium text-muted">
        {icon}
        {label}
      </span>

      {children}
    </label>
  );
}

const inputClass = `
  w-full rounded-lg
  border border-line
  bg-surface
  p-4
  text-sm font-medium
  text-ink
  outline-none
  transition-all
  focus:ring-2 focus:ring-primary/30
  disabled:cursor-not-allowed
  disabled:opacity-60
  
  
  
`;
