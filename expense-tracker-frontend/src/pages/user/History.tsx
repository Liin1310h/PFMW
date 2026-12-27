import { useState, useMemo, useEffect, useRef } from "react";
import { useSettings } from "../../context/SettingsContext";
import Layout from "../Layout";
import FilterBar from "../../components/FilterBar";
import {
  deleteTransaction,
  exportTransactions,
  getTransactions,
  type GetTransactionsParams,
} from "../../services/transactionsService";
import { DynamicIcon } from "../../components/Base/DynamicIcon";
import { Edit2, FileDown, ListFilter, Loader2, Trash2 } from "lucide-react";
import type { Category } from "../../types/category";
import { getCategories } from "../../services/categoriesService";
import toast from "react-hot-toast";
import ModalPortal from "../../components/Base/ModalPortal";
import ConfirmModal from "../../components/Base/Modal";
import EditTransactionModal from "../../components/Transaction/EditTransactionModal";
import { useTranslation } from "../../hook/useTranslation";
import LayoutSkeleton from "../LayoutSkeleton";
import { useNavigate, useSearchParams } from "react-router-dom";
import { amountSign, formatMoney } from "../../utils/formatMoney";
import SearchInput from "../../components/Base/SearchInput";
import TransactionDetail from "../../components/Transaction/TransactionDetail";
import {
  canEditOrDelete,
  getAmountColor,
  getTypeIcon,
  type HistoryTransaction,
} from "../../components/Transaction/historyHelpers";
import {
  TransactionType,
  type TransactionType as TransactionTypeValue,
} from "../../types/enum";
import { formatDay, formatDayMonth } from "../../utils/formatDate";

type TransactionTypeFilter = "all" | TransactionTypeValue;
export default function History() {
  const { t, language } = useTranslation();
  const { currency } = useSettings();

  const [params] = useSearchParams();
  const dateParam = params.get("date");
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState<HistoryTransaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);

  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [pageSize, setPageSize] = useState(15);

  const [showFilter, setShowFilter] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [type, setType] = useState<TransactionTypeFilter>("all");
  const [fromDate, setFromDate] = useState(dateParam || "");
  const [toDate, setToDate] = useState(dateParam || "");
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null,
  );

  const [sortBy, setSortBy] = useState("newest");

  const [selectedTransaction, setSelectedTransaction] =
    useState<HistoryTransaction | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedTransId, setSelectedTransId] = useState<number | null>(null);
  const [editingTransaction, setEditingTransaction] =
    useState<HistoryTransaction | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [exporting, setExporting] = useState(false);

  const requestIdRef = useRef(0);

  useEffect(() => {
    getCategories().then(setCategories).catch(console.error);
  }, []);

  const fetchHistory = async (targetPage: number) => {
    const currentRequestId = ++requestIdRef.current;
    setLoading(true);

    try {
      const params: GetTransactionsParams = {
        searchQuery: searchTerm || undefined,
        type: type !== "all" ? type : undefined,
        categoryId: selectedCategoryId || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page: targetPage,
        pageSize,
      };

      const response = await getTransactions(params);

      if (currentRequestId !== requestIdRef.current) return;

      setTransactions(response.items || []);
      setTotalCount(response.totalCount || 0);
      setPage(targetPage);

      const totalPages = Math.ceil((response.totalCount || 0) / pageSize);
      setHasMore(targetPage < totalPages);
    } catch (error) {
      console.error("Lỗi khi lấy danh sách giao dịch", error);
      toast.error(t.common.error);
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchHistory(1);
    }, 150);

    return () => clearTimeout(timer);
  }, [searchTerm, type, fromDate, toDate, selectedCategoryId, pageSize]);

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      switch (sortBy) {
        case "newest":
          return (
            new Date(b.transactionDate).getTime() -
            new Date(a.transactionDate).getTime()
          );

        case "oldest":
          return (
            new Date(a.transactionDate).getTime() -
            new Date(b.transactionDate).getTime()
          );

        case "az":
          return (a.note || a.categoryName || "").localeCompare(
            b.note || b.categoryName || "",
          );

        case "za":
          return (b.note || b.categoryName || "").localeCompare(
            a.note || a.categoryName || "",
          );

        default:
          return 0;
      }
    });
  }, [transactions, sortBy]);

  const getTypeLabel = (item: HistoryTransaction) => {
    switch (item.type) {
      case TransactionType.Transfer:
        return t.common.transfer;
      case TransactionType.Borrow:
        return t.common.borrow;
      case TransactionType.Lend:
        return t.common.lend;
      case TransactionType.Income:
        return t.common.income;
      case TransactionType.Expense:
        return t.common.expense;
      default:
        return item.categoryName || String(item.type);
    }
  };

  const getCategoryDisplayLabel = (item: HistoryTransaction) => {
    const categoryName = item.categoryName?.trim();

    if (categoryName) {
      return categoryName;
    }

    if (
      item.type === TransactionType.Expense ||
      item.type === TransactionType.Income
    ) {
      return language === "vi" ? "Chưa phân loại" : "Uncategorized";
    }

    /*
     * Chuyển tiền, cho vay và đi vay không sử dụng Category,
     * nên vẫn hiển thị loại giao dịch.
     */
    return getTypeLabel(item);
  };

  const getDisplayTitle = (item: HistoryTransaction) => {
    if (item.note && item.note.trim() && item.note !== "0") return item.note;
    return item.categoryName || getTypeLabel(item);
  };

  const dynamicTitle = useMemo(() => {
    let typeLabel = t.history.allTransactions;

    switch (type) {
      case TransactionType.Income:
        typeLabel = t.history.allIncomes;
        break;
      case TransactionType.Expense:
        typeLabel = t.history.allExpenses;
        break;
      case TransactionType.Lend:
        typeLabel = t.history.allLends;
        break;
      case TransactionType.Borrow:
        typeLabel = t.history.allBorrows;
        break;
      case TransactionType.Transfer:
        typeLabel = t.history.allTransfers;
        break;
    }

    const selectedCat = categories.find((c) => c.id === selectedCategoryId);

    const catLabel = selectedCat
      ? language === "vi"
        ? ` thuộc ${selectedCat.name}`
        : ` in ${selectedCat.name}`
      : "";

    let dateLabel = "";

    if (fromDate && toDate) {
      const fromDateLabel = formatDay(fromDate);
      const toDateLabel = formatDay(toDate);

      dateLabel =
        fromDate === toDate
          ? language === "vi"
            ? ` trong ${fromDateLabel}`
            : ` on ${fromDateLabel}`
          : language === "vi"
            ? ` từ ${fromDateLabel} tới ${toDateLabel}`
            : ` from ${fromDateLabel} to ${toDateLabel}`;
    } else if (fromDate) {
      const fromDateLabel = formatDay(fromDate);
      dateLabel =
        language === "vi" ? ` từ ${fromDateLabel}` : ` from ${fromDateLabel}`;
    } else if (toDate) {
      const toDateLabel = formatDay(toDate);
      dateLabel =
        language === "vi" ? ` đến ${toDateLabel}` : ` until ${toDateLabel}`;
    }

    return `${typeLabel}${catLabel}${dateLabel}`;
  }, [type, selectedCategoryId, fromDate, toDate, language, categories, t]);

  const handleEditClick = (transaction: HistoryTransaction) => {
    if (!canEditOrDelete(transaction)) {
      toast.error(t.loan.loanTransactionCannotEditHere);
      return;
    }

    /*
     * Gán dữ liệu trước khi mount modal.
     * Modal chỉ được render khi editingTransaction đã có giá trị.
     */
    setEditingTransaction({
      ...transaction,
    });
    setIsEditModalOpen(true);
  };

  const openDeleteModal = (transaction: HistoryTransaction) => {
    if (!canEditOrDelete(transaction)) {
      toast.error(t.loan.loanTransactionCannotEditHere);
      return;
    }

    setSelectedTransId(transaction.id);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (selectedTransId === null) return;

    try {
      await deleteTransaction(selectedTransId);
      toast.success(t.common.deleteSuccess);

      setTransactions((prev) => prev.filter((x) => x.id !== selectedTransId));
      setTotalCount((prev) => prev - 1);

      if (selectedTransaction?.id === selectedTransId) {
        setSelectedTransaction(null);
        setIsDetailOpen(false);
      }
    } catch (error) {
      toast.error(
        t.history.errorDelete.replace("{error}", (error as Error).message),
      );
    } finally {
      setIsDeleteModalOpen(false);
      setSelectedTransId(null);
    }
  };

  const downloadTransactionsExcel = async (params: GetTransactionsParams) => {
    try {
      const blob = await exportTransactions(params);
      const url = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = "transactions.xlsx";
      document.body.appendChild(a);
      a.click();

      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed", error);
    }
  };

  const handleExport = async () => {
    try {
      setExporting(true);

      await downloadTransactionsExcel({
        categoryId: selectedCategoryId || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
    } catch (error) {
      console.error(error);
      toast.error(t.history.exportFailed);
    } finally {
      setExporting(false);
    }
  };

  const hasFilter = Boolean(
    searchTerm.trim() ||
      type !== "all" ||
      fromDate ||
      toDate ||
      selectedCategoryId,
  );

  const clearFilters = () => {
    setSearchTerm("");
    setType("all");
    setFromDate("");
    setToDate("");
    setSelectedCategoryId(null);
    navigate("/history");
  };

  // Đang tìm kiếm thì giữ nguyên trang, nếu không ô tìm kiếm sẽ mất focus.
  if (loading && transactions.length === 0 && !hasFilter)
    return <LayoutSkeleton />;

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="mx-auto flex max-w-8xl flex-col pb-1">
          {/* Header */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 pb-3">
            <h1 className="text-xl font-semibold text-ink tracking-tight leading-tight">
              {dynamicTitle}
            </h1>

            <div className="flex items-center gap-2">
              <p className="text-sm text-muted lowercase">
                {totalCount} {t.history.results}
              </p>
            </div>
          </div>

          {/* Toolbar */}
          <div className="mb-3 flex flex-wrap justify-between gap-3">
            <div className="w-full sm:max-w-sm">
              <SearchInput
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder={t.common.search}
              />
            </div>

            <div className="flex gap-2 justify-end">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 rounded-lg bg-surface border border-line text-sm font-medium text-ink outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="newest">{t.history.newest}</option>
                <option value="oldest">{t.history.oldest}</option>
                <option value="az">A → Z</option>
                <option value="za">Z → A</option>
              </select>

              <button
                onClick={() => setShowFilter(!showFilter)}
                type="button"
                aria-expanded={showFilter}
                className="btn-secondary px-3"
              >
                <ListFilter size={18} />
                {t.history.filter}
              </button>

              <button
                onClick={handleExport}
                disabled={exporting}
                type="button"
                className="btn-secondary px-3"
              >
                {exporting ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <FileDown size={18} />
                )}
                {t.history.export}
              </button>
            </div>
          </div>

          {/* Content */}
          <div
            className={`grid grid-cols-1 gap-2 items-start ${
              showFilter
                ? "lg:grid-cols-[minmax(0,1fr)_320px]"
                : "lg:grid-cols-1"
            }`}
          >
            {/* Table card */}
            <div
              className="relative overflow-hidden bg-surface rounded-xl border border-line"
            >
              {loading && (
                <div className="p-12 flex justify-center">
                  <Loader2 className="animate-spin text-primary" />
                </div>
              )}

              {!loading && transactions.length > 0 && (
                <>
                  <div className="overflow-x-auto custom-scrollbar">
                    <div>
                      <table
                        className="w-full table-fixed border-collapse text-left"
                      >
                        <thead className="sticky top-0 z-10 bg-subtle">
                          <tr className="border-b border-line">
                            <th className="p-4 text-sm font-medium text-muted">
                              {t.common.transactions} / {t.common.categories}
                            </th>

                            <th className="w-[20%] p-4 text-sm font-medium text-muted hidden md:table-cell">
                              {t.common.accounts}
                            </th>

                            <th className="w-28 p-4 text-sm font-medium text-muted hidden md:table-cell">
                              {t.common.date}
                            </th>

                            <th className="w-36 p-4 text-sm font-medium text-muted text-right">
                              {t.common.amount}
                            </th>

                            <th className="p-4 text-sm font-medium text-muted hidden w-28 text-center md:table-cell">
                              {t.common.actions}
                            </th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-line">
                          {sortedTransactions.map((item) => {
                            const disabledActions = !canEditOrDelete(item);
                            const displayTitle = getDisplayTitle(item);
                            const categoryDisplayLabel =
                              getCategoryDisplayLabel(item);

                            const showCategorySubtitle =
                              categoryDisplayLabel !== displayTitle;

                            return (
                              <tr
                                key={item.id}
                                onClick={(e) => {
                                  if (
                                    (e.target as HTMLElement).closest("button")
                                  ) {
                                    return;
                                  }

                                  setSelectedTransaction(item);
                                  setIsDetailOpen(true);
                                }}
                                className="group hover:bg-subtle transition-colors cursor-pointer"
                              >
                                <td className="p-2">
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-primary-soft text-primary`}
                                    >
                                      <DynamicIcon
                                        name={getTypeIcon(item)}
                                        size={18}
                                      />
                                    </div>

                                    <div className="min-w-0">
                                      <p className="font-semibold text-sm text-ink truncate">
                                        {displayTitle}
                                      </p>

                                      <p className="truncate text-sm text-muted">
                                        <span className="md:hidden">
                                          {formatDayMonth(item.transactionDate)}
                                          {showCategorySubtitle && " · "}
                                        </span>
                                        {showCategorySubtitle &&
                                          categoryDisplayLabel}
                                      </p>
                                    </div>
                                  </div>
                                </td>

                                <td className="p-2 hidden md:table-cell">
                                  <span className="block truncate px-2 text-sm text-muted">
                                    {item.accountName || "--"}
                                  </span>
                                </td>

                                <td className="p-2 text-xs text-muted hidden md:table-cell">
                                  {formatDay(item.transactionDate)}
                                </td>

                                <td
                                  className={`p-2 text-right font-semibold text-sm whitespace-nowrap ${getAmountColor(
                                    item,
                                  )}`}
                                >
                                  {amountSign(item.type)}
                                  {formatMoney(
                                    item.amount,
                                    item.currency || currency,
                                  )}
                                </td>

                                <td className="hidden p-2 md:table-cell">
                                  <div className="flex items-center justify-center">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEditClick(item);
                                      }}
                                      disabled={disabledActions}
                                      className={`p-2 rounded-xl transition-colors ${
                                        disabledActions
                                          ? "text-muted cursor-not-allowed"
                                          : "text-muted hover:bg-subtle hover:text-ink"
                                      }`}
                                      title={
                                        disabledActions
                                          ? t.history.editLoanInLoanScreen
                                          : t.common.edit
                                      }
                                    >
                                      <Edit2 size={16} />
                                    </button>

                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDeleteModal(item);
                                      }}
                                      disabled={disabledActions}
                                      className={`p-2 rounded-xl transition-colors ${
                                        disabledActions
                                          ? "text-muted cursor-not-allowed"
                                          : "text-danger hover:bg-danger-soft"
                                      }`}
                                      title={
                                        disabledActions
                                          ? t.history.editLoanInLoanScreen
                                          : t.common.delete
                                      }
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Pagination */}
                  <div
                    className="px-4 py-3 border-t border-line bg-subtle flex flex-row items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-muted">
                        {t.common.show}
                      </span>

                      <select
                        value={pageSize}
                        onChange={(e) => setPageSize(Number(e.target.value))}
                        className="bg-surface border border-line text-ink rounded-xl text-sm font-medium py-1 px-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
                      >
                        {[5, 10, 15, 30, 50, 100].map((size) => (
                          <option
                            key={size}
                            value={size}
                            className="bg-surface text-ink"
                          >
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="text-sm font-medium text-muted">
                      {t.common.page} {page} /{" "}
                      {Math.max(1, Math.ceil(totalCount / pageSize))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => fetchHistory(page - 1)}
                        disabled={page === 1 || loading}
                        className="px-3 py-1.5 rounded-xl border border-line text-muted text-sm font-medium hover:bg-surface disabled:opacity-30 transition-all"
                      >
                        {t.common.prev}
                      </button>

                      <button
                        onClick={() => fetchHistory(page + 1)}
                        disabled={!hasMore || loading}
                        className="px-4 py-1.5 rounded-xl bg-primary text-on-primary text-sm font-medium disabled:bg-subtle disabled:opacity-60 transition-all"
                      >
                        {t.common.next}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {!loading && transactions.length === 0 && (
                <div className="px-5 py-16 text-center text-sm text-muted">
                  <p>{hasFilter ? t.history.noMatch : t.history.empty}</p>
                  {hasFilter ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="btn-secondary mt-4"
                    >
                      {t.common.clearFilters}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate("/addExpense")}
                      className="btn-primary mt-4"
                    >
                      {t.nav.addExpense}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* FilterBar */}
            {showFilter && (
              <aside className="order-first self-start lg:order-none lg:sticky lg:top-4">
                <div
                  className="overflow-hidden rounded-xl bg-surface border border-line"
                >
                  <FilterBar
                    type={type}
                    setType={setType}
                    fromDate={fromDate}
                    setFromDate={setFromDate}
                    toDate={toDate}
                    setToDate={setToDate}
                    categories={categories}
                    selectedCategoryId={selectedCategoryId}
                    setSelectedCategoryId={setSelectedCategoryId}
                    getCategoryLabel={(c) => c.name}
                    onReset={clearFilters}
                  />
                </div>
              </aside>
            )}
          </div>

          <ConfirmModal
            isOpen={isDeleteModalOpen}
            onClose={() => {
              setIsDeleteModalOpen(false);
              setSelectedTransId(null);
            }}
            onConfirm={confirmDelete}
            title={t.history.confirmDeleteTitle}
            description={t.history.confirmDeleteDesc}
            confirmText={t.common.delete}
            cancelText={t.common.cancel}
            variant="danger"
          />

          {isEditModalOpen && editingTransaction && (
            <EditTransactionModal
              key={editingTransaction.id}
              isOpen
              onClose={() => {
                setIsEditModalOpen(false);
                setEditingTransaction(null);
              }}
              transactionData={editingTransaction}
              onSuccess={async () => {
                setIsEditModalOpen(false);
                setEditingTransaction(null);
                await fetchHistory(1);
              }}
            />
          )}

          {isDetailOpen && selectedTransaction && (
            <ModalPortal
              label={t.transaction.transactionDetails}
              onClose={() => {
                setIsDetailOpen(false);
                setSelectedTransaction(null);
              }}
            >
              <div className="absolute inset-0 flex items-center justify-center bg-scrim p-4">
              <TransactionDetail
                transaction={selectedTransaction}
                onEdit={
                  canEditOrDelete(selectedTransaction)
                    ? () => {
                        setIsDetailOpen(false);
                        handleEditClick(selectedTransaction);
                      }
                    : undefined
                }
                onDelete={
                  canEditOrDelete(selectedTransaction)
                    ? () => {
                        setIsDetailOpen(false);
                        openDeleteModal(selectedTransaction);
                      }
                    : undefined
                }
                onClose={() => {
                  setIsDetailOpen(false);
                  setSelectedTransaction(null);
                }}
              />
              </div>
            </ModalPortal>
          )}
        </div>
      </div>
    </Layout>
  );
}
