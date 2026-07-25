import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import dayjs from "dayjs";
import toast from "react-hot-toast";

import type {
  BudgetDto,
  BudgetModalData,
  BudgetRow,
  CreateDefaultBudgetRequest,
} from "../../types/budget";

import type { Category } from "../../types/category";

import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Flame,
  Plus,
  Settings2,
  Target,
  TriangleAlert,
  Wallet,
} from "lucide-react";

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

          categoryColor: budget.categoryColor || "#6F8F72",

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

  const summaryTone =
    totalPercent > 100 ? "danger" : totalPercent >= 80 ? "warning" : "safe";

  const summaryClass =
    summaryTone === "danger"
      ? "bg-[#C86B3C] shadow-[0_18px_45px_rgba(200,107,60,0.24)]"
      : summaryTone === "warning"
        ? "bg-[#D6B56D] shadow-[0_18px_45px_rgba(214,181,109,0.24)]"
        : "bg-[#263B2B] shadow-[0_18px_45px_rgba(38,59,43,0.24)]";

  if (loading) {
    return <LayoutSkeleton />;
  }

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="mx-auto w-full max-w-screen-2xl space-y-5 px-2 animate-in fade-in slide-in-from-bottom-4 duration-700 sm:px-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-3">
            <div className="max-w-xs flex-1">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={t.common.search}
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Month */}
              <div
                className="flex items-center gap-1 rounded-2xl
                border border-[#D6B56D]/40
                bg-[#FFF9E8]/90 p-1
                text-[#263B2B]
                shadow-[0_10px_24px_rgba(38,59,43,0.06)]
                dark:border-[#F4E7C5]/10
                dark:bg-[#263B2B]/70
                dark:text-[#F4E7C5]"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth(currentMonth.subtract(1, "month"))
                  }
                  className="rounded-xl p-2 transition-all hover:bg-[#F4E7C5]/80 active:scale-95 dark:hover:bg-[#F4E7C5]/10"
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    (
                      document.getElementById(
                        "budget-month-picker",
                      ) as HTMLInputElement
                    )?.showPicker?.()
                  }
                  className="whitespace-nowrap px-2 py-2 text-xs font-black sm:text-sm"
                >
                  {currentMonth.format("MMM YYYY")}
                </button>

                <input
                  id="budget-month-picker"
                  type="month"
                  value={month}
                  onChange={(event) => {
                    if (event.target.value) {
                      setCurrentMonth(dayjs(event.target.value));
                    }
                  }}
                  className="pointer-events-none absolute h-0 w-0 opacity-0"
                />

                <button
                  type="button"
                  onClick={() => setCurrentMonth(currentMonth.add(1, "month"))}
                  className="rounded-xl p-2 transition-all hover:bg-[#F4E7C5]/80 active:scale-95 dark:hover:bg-[#F4E7C5]/10"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Default budget */}
              <button
                type="button"
                onClick={() => setIsDefaultBudgetModalOpen(true)}
                className="flex items-center justify-center gap-2
                rounded-2xl border border-[#D6B56D]/45
                bg-[#FFF9E8] p-3
                text-xs font-black
                text-[#263B2B]
                transition-all
                hover:bg-[#F4E7C5]
                active:scale-95
                dark:border-[#F4E7C5]/10
                dark:bg-[#263B2B]/70
                dark:text-[#F4E7C5]"
              >
                <Settings2 size={16} />

                <span className="hidden lg:inline">
                  {language === "vi" ? "Ngân sách mặc định" : "Default budget"}
                </span>
              </button>

              {/* Add */}
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="flex items-center justify-center gap-1
                rounded-2xl bg-[#C86B3C]
                p-3 text-xs font-black uppercase
                tracking-wider text-[#FFF4D8]
                shadow-[0_14px_32px_rgba(200,107,60,0.25)]
                transition-all hover:bg-[#9F4D2E]
                active:scale-95 sm:px-4"
              >
                <Plus size={16} strokeWidth={3} />

                <span className="hidden sm:inline">{t.common.add}</span>
              </button>
            </div>
          </div>

          {/* Summary */}
          <div
            className={`relative overflow-hidden rounded-[2rem] p-5 text-[#FFF4D8] lg:p-6 ${summaryClass}`}
          >
            <div className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full bg-[#D6B56D]/22 blur-3xl" />

            <div className="pointer-events-none absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-[#C86B3C]/14 blur-3xl" />

            <div className="relative z-10 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.4fr_.9fr]">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF4D8]/15">
                    <Wallet size={20} />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#D6B56D]">
                      {t.budget.monthlyOverview}
                    </p>

                    <p className="truncate text-xl font-black tracking-tight lg:text-2xl">
                      {formatMoney(totalSpent)} / {formatMoney(totalBudget)}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-end justify-between">
                    <span className="text-sm font-bold text-[#FFF4D8]/80">
                      {t.budget.budgetUsage}
                    </span>

                    <span className="text-base font-black lg:text-lg">
                      {totalPercent.toFixed(0)}%
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-[#FFF4D8]/20">
                    <div
                      className="h-full rounded-full bg-[#FFF4D8] transition-all duration-500"
                      style={{
                        width: `${Math.min(totalPercent, 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <SummaryValue label={t.common.budget} value={totalBudget} />

                  <SummaryValue
                    label={t.budget.spentLabel}
                    value={totalSpent}
                  />

                  <SummaryValue
                    label={t.budget.remaining}
                    value={totalRemaining}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 self-stretch lg:grid-cols-1 xl:grid-cols-3">
                <StatusCount
                  icon={<TriangleAlert size={18} />}
                  label={t.budget.warning}
                  value={warningCount}
                />

                <StatusCount
                  icon={<Flame size={18} />}
                  label={t.budget.exceeded}
                  value={dangerCount}
                />

                <StatusCount
                  icon={<CheckCircle2 size={18} />}
                  label={t.budget.safe}
                  value={safeCount}
                />
              </div>
            </div>
          </div>

          {/* Budget list */}
          <div
            className="overflow-hidden rounded-[2rem]
            border border-[#D6B56D]/40
            bg-[#FFF9E8]/90
            shadow-[0_18px_45px_rgba(38,59,43,0.08)]
            dark:border-[#F4E7C5]/10
            dark:bg-[#263B2B]/70"
          >
            <div className="border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
              <h2 className="text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                {t.budget.budgetByCategory}
              </h2>
            </div>

            {filteredRows.length === 0 ? (
              <div className="flex flex-col items-center py-20 text-[#7A6F45] dark:text-[#D6B56D]">
                <Target size={32} className="mb-3 opacity-50" />

                <p className="text-sm font-bold">
                  {search.trim()
                    ? t.budget.noData
                    : language === "vi"
                      ? "Chưa có ngân sách trong tháng này."
                      : "No budgets for this month."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#D6B56D]/30 dark:divide-[#F4E7C5]/10">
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

function SummaryValue({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-[#FFF4D8]/10 bg-[#FFF4D8]/10 p-3 lg:flex-row lg:items-center lg:justify-between lg:gap-2">
      <p className="text-[10px] font-bold uppercase text-[#FFF4D8]/70">
        {label}
      </p>

      <p className="break-words text-sm font-black">{formatMoney(value)}</p>
    </div>
  );
}

function StatusCount({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="flex flex-col justify-center rounded-2xl border border-[#FFF4D8]/10 bg-[#FFF4D8]/10 p-3 text-center">
      <div className="mx-auto mb-2">{icon}</div>

      <p className="text-[10px] font-bold uppercase text-[#FFF4D8]/70">
        {label}
      </p>

      <p className="mt-1 text-lg font-black">{value}</p>
    </div>
  );
}
