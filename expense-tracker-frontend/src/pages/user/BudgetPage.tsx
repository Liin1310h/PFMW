import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import dayjs from "dayjs";
import toast from "react-hot-toast";

import type {
  BudgetDto,
  BudgetModalData,
  BudgetRow,
  CreateDefaultBudgetRequest,
} from "../../types/budget";

import type { Category } from "../../types/category";

import { Plus, Settings2, Target } from "lucide-react";
import OLyBar from "../../components/Base/OLyBar";
import PeriodNav from "../../components/Base/PeriodNav";

import Layout from "../Layout";
import LayoutSkeleton from "../LayoutSkeleton";

import SearchInput from "../../components/Base/SearchInput";
import BudgetItem from "../../components/Budget/BudgetItem";
import BudgetModal from "../../components/Budget/BudgetModal";
import DefaultBudgetModal from "../../components/Budget/DefaultBudgetModal";

import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";

import {
  deleteBudget,
  getBudgets,
  upsertBudget,
} from "../../services/budgetService";

import { createDefaultBudget } from "../../services/defaultBudgetService";

import { getCategories } from "../../services/categoriesService";

import { formatMoney } from "../../utils/formatMoney";
import { getErrorMessage } from "../../utils/getErrorMessage";

export default function BudgetPage() {
  const monthPickerRef = useRef<HTMLInputElement>(null);
  const { t } = useTranslation();

  const { language, currency: defaultCurrency } = useSettings();

  const [budgets, setBudgets] = useState<BudgetDto[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);

  const [selectedBudget, setSelectedBudget] = useState<BudgetModalData | null>(
    null,
  );

  const [currentMonth, setCurrentMonth] = useState(dayjs());

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [isDefaultBudgetModalOpen, setIsDefaultBudgetModalOpen] =
    useState(false);

  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const locale = language === "vi" ? "vi" : "en";

    dayjs.locale(locale);

    setCurrentMonth((previous) => previous.locale(locale));
  }, [language]);

  const month = useMemo(() => currentMonth.format("YYYY-MM"), [currentMonth]);

  const fetchData = useCallback(async () => {
    setLoading(true);

    try {
      const [budgetData, categoryData] = await Promise.all([
        getBudgets(month),
        getCategories(),
      ]);

      setBudgets(Array.isArray(budgetData) ? budgetData : []);

      setCategories(Array.isArray(categoryData) ? categoryData : []);
    } catch (error) {
      console.error("Load budget page error:", error);

      setBudgets([]);
      setCategories([]);

      toast.error(getErrorMessage(error, t.error.general));
    } finally {
      setLoading(false);
    }
  }, [month, t.error.general]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  /**
   * Modal được phép chọn cả danh mục cha và danh mục con.
   * Không loại bỏ danh mục cha như logic cũ.
   */
  const budgetCategories = useMemo(
    () =>
      categories
        .filter((category) => category.type === 1 && !category.isArchived)
        .sort((first, second) => {
          const firstIsRoot = first.parentCategoryId === null;

          const secondIsRoot = second.parentCategoryId === null;

          if (firstIsRoot !== secondIsRoot) {
            return firstIsRoot ? -1 : 1;
          }

          return first.name.localeCompare(
            second.name,
            language === "vi" ? "vi" : "en",
          );
        }),
    [categories, language],
  );

  /**
   * Trang chỉ hiển thị các ngân sách đang được theo dõi.
   * Budget Amount = 0 là bản ghi tắt riêng trong tháng,
   * không cần hiển thị cho người dùng.
   */
  const rows = useMemo<BudgetRow[]>(() => {
    return budgets
      .filter((budget) => Number(budget.amount) > 0)
      .map((budget) => {
        const amount = Number(budget.amount);

        const spent = Number(budget.spent);

        const remaining = Number(budget.remaining);

        const percent = Number(budget.percentage);

        let status: BudgetRow["status"] = "safe";

        if (percent > 100) {
          status = "danger";
        } else if (percent >= 80) {
          status = "warning";
        }

        return {
          budgetId: budget.id,

          userCategoryId: budget.userCategoryId,

          parentCategoryId: budget.parentCategoryId,

          categoryName: budget.categoryName,

          categoryIcon: budget.categoryIcon || "Tag",

          categoryColor: budget.categoryColor || "#56488F",

          amount,
          originalAmount: amount,

          spent,
          remaining,
          percent,

          currency: budget.currency || defaultCurrency,

          status,

          isAutoAllocated: budget.isAutoAllocated,

          canEdit: budget.canEdit,

          canDelete: budget.canDelete,
        };
      });
  }, [budgets, defaultCurrency]);

  /**
   * Nếu một nhánh có Budget cha, dùng Budget cha
   * để tính tổng trang và không cộng lại Budget con.
   *
   * Nếu nhánh không có Budget cha, tổng được tính từ
   * các Budget con đang tồn tại.
   */
  const summaryRows = useMemo(() => {
    const budgetCategoryIds = new Set(rows.map((row) => row.userCategoryId));

    return rows.filter((row) => {
      if (row.parentCategoryId === null) {
        return true;
      }

      return !budgetCategoryIds.has(row.parentCategoryId);
    });
  }, [rows]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return rows
      .filter((row) =>
        row.categoryName.toLowerCase().includes(normalizedSearch),
      )
      .sort((first, second) => {
        if (
          first.parentCategoryId === null &&
          second.parentCategoryId !== null
        ) {
          return -1;
        }

        if (
          first.parentCategoryId !== null &&
          second.parentCategoryId === null
        ) {
          return 1;
        }

        const weight = {
          danger: 0,
          warning: 1,
          safe: 2,
          "no-budget": 3,
        };

        if (weight[first.status] !== weight[second.status]) {
          return weight[first.status] - weight[second.status];
        }

        return first.categoryName.localeCompare(
          second.categoryName,
          language === "vi" ? "vi" : "en",
        );
      });
  }, [rows, search, language]);

  const totalBudget = useMemo(
    () => summaryRows.reduce((total, row) => total + row.amount, 0),
    [summaryRows],
  );

  const totalSpent = useMemo(
    () => summaryRows.reduce((total, row) => total + row.spent, 0),
    [summaryRows],
  );

  const totalRemaining = totalBudget - totalSpent;

  const totalPercent = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  const warningCount = useMemo(
    () => rows.filter((row) => row.status === "warning").length,
    [rows],
  );

  const dangerCount = useMemo(
    () => rows.filter((row) => row.status === "danger").length,
    [rows],
  );

  const safeCount = useMemo(
    () => rows.filter((row) => row.status === "safe").length,
    [rows],
  );

  const handleOpenAddModal = () => {
    setSelectedBudget(null);
    setIsModalOpen(true);
  };

  const handleEditClick = (row: BudgetRow) => {
    if (!row.canEdit) {
      return;
    }

    const matchedBudget = budgets.find(
      (budget) => budget.userCategoryId === row.userCategoryId,
    );

    if (!matchedBudget) {
      return;
    }

    const childAllocations = budgets
      .filter(
        (budget) =>
          budget.parentCategoryId === matchedBudget.userCategoryId &&
          Number(budget.amount) > 0,
      )
      .map((budget) => ({
        userCategoryId: budget.userCategoryId,

        amount: Number(budget.amount),
      }));

    setSelectedBudget({
      id: matchedBudget.id,

      userCategoryId: matchedBudget.userCategoryId,

      amount: Number(matchedBudget.amount),

      currency: matchedBudget.currency,

      childAllocations:
        childAllocations.length > 0 ? childAllocations : undefined,
    });

    setIsModalOpen(true);
  };

  const handleDeleteBudget = async (row: BudgetRow) => {
    if (!row.budgetId || !row.canDelete) {
      return;
    }

    try {
      await deleteBudget(row.budgetId);

      toast.success(t.common.deleteSuccess);

      await fetchData();
    } catch (error) {
      console.error("Delete budget error:", error);

      toast.error(getErrorMessage(error, t.error.general));
    }
  };

  const handleSaveBudget = async (data: BudgetModalData) => {
    try {
      await upsertBudget({
        userCategoryId: data.userCategoryId,

        amount: data.amount,

        currency: data.currency,

        month,

        childAllocations: data.childAllocations,
      });

      toast.success(
        selectedBudget ? t.budget.successUpdate : t.budget.successAdd,
      );

      setIsModalOpen(false);
      setSelectedBudget(null);

      await fetchData();
    } catch (error) {
      console.error("Save budget error:", error);

      toast.error(getErrorMessage(error, t.error.general));
    }
  };

  const handleSaveDefaultBudgets = async (
    requests: CreateDefaultBudgetRequest[],
  ) => {
    try {
      /*
       * Gọi tuần tự để backend có thể đồng bộ
       * cấu trúc cha-con sau từng request.
       */
      for (const request of requests) {
        await createDefaultBudget(request);
      }

      toast.success(
        language === "vi"
          ? "Đã lưu ngân sách mặc định."
          : "Default budgets saved.",
      );

      setIsDefaultBudgetModalOpen(false);

      await fetchData();
    } catch (error) {
      console.error("Save default budgets error:", error);

      toast.error(getErrorMessage(error, t.error.general));
    }
  };

  if (loading) {
    return <LayoutSkeleton />;
  }

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="mx-auto w-full max-w-screen-2xl space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:max-w-xs sm:flex-1">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={t.common.search}
              />
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <PeriodNav
                onPrev={() => setCurrentMonth(currentMonth.subtract(1, "month"))}
                onNext={() => setCurrentMonth(currentMonth.add(1, "month"))}
              >
                <button
                  type="button"
                  onClick={() => monthPickerRef.current?.showPicker?.()}
                  className="min-h-11 whitespace-nowrap px-1 md:min-h-9"
                >
                  {currentMonth.format("MM/YYYY")}
                </button>
                <input
                  ref={monthPickerRef}
                  type="month"
                  tabIndex={-1}
                  aria-label={t.budget.pickMonth}
                  value={month}
                  onChange={(event) => {
                    if (event.target.value) {
                      setCurrentMonth(dayjs(event.target.value));
                    }
                  }}
                  className="pointer-events-none absolute h-0 w-0 opacity-0"
                />
              </PeriodNav>

              {/* Default budget */}
              <button
                type="button"
                onClick={() => setIsDefaultBudgetModalOpen(true)}
                className="btn-secondary flex-1 whitespace-nowrap px-3 sm:flex-none"
              >
                <Settings2 size={16} />

                {t.budget.defaultBudget}
              </button>

              {/* Add */}
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="btn-primary flex-1 whitespace-nowrap px-3 sm:flex-none sm:px-4"
              >
                <Plus size={16} strokeWidth={3} />

                {t.common.add}
              </button>
            </div>
          </div>

          {/* Summary */}
          <section className="panel p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <p className="text-2xl font-semibold tracking-tight">
                {formatMoney(totalSpent)}{" "}
                <span className="text-base font-normal text-muted">
                  / {formatMoney(totalBudget)}
                </span>
              </p>
              <p
                className={
                  totalRemaining < 0 ? "font-medium text-danger" : "text-muted"
                }
              >
                {t.budget.remaining}: {formatMoney(totalRemaining)} (
                {totalPercent.toFixed(0)}%)
              </p>
            </div>

            <div className="mt-3">
              <OLyBar percent={totalPercent} label={t.budget.budgetUsage} />
            </div>

            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
              <span className={dangerCount > 0 ? "text-danger" : ""}>
                {t.budget.exceeded}: {dangerCount}
              </span>
              <span>
                {t.budget.warning}: {warningCount}
              </span>
              <span>
                {t.budget.safe}: {safeCount}
              </span>
            </p>
          </section>

          {/* Budget list */}
          <div
            className="overflow-hidden rounded-xl border border-line bg-surface"
          >
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-base font-semibold text-ink">
                {t.budget.budgetByCategory}
              </h2>
            </div>

            {filteredRows.length === 0 ? (
              <div className="flex flex-col items-center py-20 text-muted">
                <Target size={32} className="mb-3 opacity-50" />

                <p className="text-sm font-medium">
                  {search.trim()
                    ? t.budget.noData
                    : t.budget.emptyMonth}
                </p>
                <button
                  type="button"
                  onClick={
                    search.trim() ? () => setSearch("") : handleOpenAddModal
                  }
                  className={`mt-4 ${search.trim() ? "btn-secondary" : "btn-primary"}`}
                >
                  {search.trim() ? t.common.clearSearch : t.budget.setBudget}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-line">
                {filteredRows.map((row) => (
                  <BudgetItem
                    key={row.userCategoryId}
                    row={row}
                    onEdit={() => handleEditClick(row)}
                    onDelete={() => void handleDeleteBudget(row)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <BudgetModal
          key={selectedBudget ? `edit-${selectedBudget.userCategoryId}` : "new"}
          isOpen={isModalOpen}
          initialData={selectedBudget}
          categories={budgetCategories}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedBudget(null);
          }}
          onSave={handleSaveBudget}
        />

        <DefaultBudgetModal
          isOpen={isDefaultBudgetModalOpen}
          categories={categories}
          defaultMonth={month}
          onClose={() => setIsDefaultBudgetModalOpen(false)}
          onSave={handleSaveDefaultBudgets}
        />
      </div>
    </Layout>
  );
}
