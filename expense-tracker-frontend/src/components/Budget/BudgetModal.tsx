import { useEffect, useMemo, useState, type ReactNode } from "react";

import { ChevronDown, DollarSign, LayoutGrid, Target, X } from "lucide-react";

import toast from "react-hot-toast";

import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";

import {
  formatInputByCurrency,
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
        ? formatInputByCurrency(initialData.amount.toString(), nextCurrency)
        : "",
    );

    const nextChildAmounts: Record<number, string> = {};

    initialData?.childAllocations?.forEach((allocation) => {
      nextChildAmounts[allocation.userCategoryId] = formatInputByCurrency(
        allocation.amount.toString(),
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
      toast.error("Tổng ngân sách con không được vượt quá ngân sách cha.");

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
    <div className="absolute inset-0 z-[100] flex items-center justify-center overflow-hidden p-4">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Đóng"
        className="absolute inset-0 cursor-default bg-[#FFF4D8]/85 dark:bg-[#1F2E24]/75 backdrop-blur-md animate-in fade-in duration-300"
        onClick={handleClose}
      />

      {/* Modal */}
      <div
        className="relative flex max-h-[92%] w-full max-w-xl flex-col overflow-hidden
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

        {/* Header */}
        <div
          className="relative z-10 flex items-center justify-between
          border-b border-[#D6B56D]/35
          bg-[#F4E7C5]/55 p-5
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
              {initialData ? t.budget.editTitle : t.budget.addNew}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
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

        {/* Body */}
        <div className="relative z-10 flex-1 space-y-5 overflow-y-auto p-6 custom-scrollbar">
          {/* Category */}
          <Field
            label={t.common.categories}
            icon={<LayoutGrid size={14} className="text-[#C86B3C]" />}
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
            icon={<DollarSign size={14} className="text-[#C86B3C]" />}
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
                className={`${inputClass} text-right text-lg font-black`}
              />

              <span className="shrink-0 text-xs font-black uppercase text-[#7A6F45] dark:text-[#D6B56D]">
                {currency}
              </span>
            </div>
          </Field>

          {/* Child allocation */}
          {selectedChildren.length > 0 && (
            <section
              className="overflow-hidden rounded-[2rem]
              border border-[#D6B56D]/35
              bg-[#F4E7C5]/25
              dark:border-[#F4E7C5]/10
              dark:bg-[#F4E7C5]/5"
            >
              <button
                type="button"
                onClick={() => setShowChildAllocations((current) => !current)}
                className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
              >
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-[#263B2B] dark:text-[#F4E7C5]">
                    Phân bổ cho danh mục con
                  </p>

                  <p className="mt-1 text-[10px] font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/50">
                    Không bắt buộc nhập tất cả danh mục con.
                  </p>
                </div>

                <ChevronDown
                  size={17}
                  className={`shrink-0 text-[#6F8F72] transition-transform ${
                    showChildAllocations ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showChildAllocations && (
                <div className="space-y-2 border-t border-[#D6B56D]/25 p-4 dark:border-[#F4E7C5]/10">
                  {selectedChildren.map((child) => (
                    <div
                      key={child.id}
                      className="flex items-center gap-3 rounded-2xl
                        border border-[#D6B56D]/25
                        bg-[#FFF9E8]/75 p-3
                        dark:border-[#F4E7C5]/10
                        dark:bg-[#263B2B]/45"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#263B2B] dark:text-[#F4E7C5]">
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
                          className="w-full rounded-xl border border-[#D6B56D]/35
                            bg-[#FFF9E8] px-3 py-2.5
                            text-right text-sm font-black
                            text-[#263B2B] outline-none
                            focus:ring-2 focus:ring-[#C86B3C]/25
                            dark:border-[#F4E7C5]/10
                            dark:bg-[#263B2B]/60
                            dark:text-[#F4E7C5]"
                        />

                        <span className="text-[9px] font-black uppercase text-[#7A6F45]">
                          {currency}
                        </span>
                      </div>
                    </div>
                  ))}

                  {childAllocations.length > 0 && (
                    <div className="flex items-center justify-between px-2 pt-2 text-[10px] font-bold">
                      <span className="text-[#7A6F45] dark:text-[#F4E7C5]/50">
                        Còn lại chưa phân bổ
                      </span>

                      <span className="text-[#6F8F72] dark:text-[#D6B56D]">
                        {formatInputByCurrency(
                          remainingAmount.toString(),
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
            className="w-full rounded-2xl
            bg-[#C86B3C] py-4
            text-xs font-black uppercase
            tracking-widest text-[#FFF4D8]
            shadow-[0_18px_45px_rgba(200,107,60,0.24)]
            transition-all
            hover:bg-[#9F4D2E]
            active:scale-95
            disabled:cursor-not-allowed
            disabled:opacity-60"
          >
            {submitting
              ? "Đang lưu..."
              : initialData
                ? t.common.save
                : t.common.add}
          </button>
        </div>
      </div>
    </div>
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
      <span className="ml-1 flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
        {icon}
        {label}
      </span>

      {children}
    </label>
  );
}

const inputClass = `
  w-full rounded-2xl
  border border-[#D6B56D]/45
  bg-[#FFF9E8]
  p-4
  text-sm font-bold
  text-[#263B2B]
  outline-none
  transition-all
  focus:ring-2 focus:ring-[#C86B3C]/30
  disabled:cursor-not-allowed
  disabled:opacity-60
  dark:border-[#F4E7C5]/10
  dark:bg-[#263B2B]/80
  dark:text-[#F4E7C5]
`;
