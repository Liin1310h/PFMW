import { fillText, getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import Layout from "../Layout";
import { useTranslation } from "../../hook/useTranslation";
import { useSettings } from "../../context/SettingsContext";
import { formatMoney } from "../../utils/formatMoney";
import { DynamicIcon } from "../../components/Base/DynamicIcon";
import { Edit2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import LayoutSkeleton from "../LayoutSkeleton";
import IconButton from "../../components/Base/IconButton";
import SegmentedControl from "../../components/Base/SegmentedControl";
import SummaryStrip from "../../components/Base/SummaryStrip";
import SearchInput from "../../components/Base/SearchInput";
import RepayModal from "../../components/Loan/RepayModal";
import LoanDetailModal from "../../components/Loan/LoanDetailModal";
import {
  deleteLoan,
  getLoans,
  type LoanResponse,
} from "../../services/loanService";
import EditLoanModal from "../../components/Loan/EditLoanModal";
import ConfirmModal from "../../components/Base/Modal";
import { LoanStatus } from "../../types/enum";
import { getErrorMessage } from "../../utils/getErrorMessage";

type ViewMode = "all" | "active" | "completed";

function isCompletedLoan(loan: LoanResponse) {
  return loan.status === LoanStatus.Completed;
}

function getRemainingPrincipal(loan: LoanResponse) {
  return Number(loan.remainingPrincipalAmount ?? 0);
}

export default function LoanPage() {
  const { t } = useTranslation();
  const { currency } = useSettings();

  const [viewMode, setViewMode] = useState<ViewMode>("active");

  const [loans, setLoans] = useState<LoanResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const [selectedLoan, setSelectedLoan] = useState<LoanResponse | null>(null);
  const [editingLoan, setEditingLoan] = useState<LoanResponse | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isRepayOpen, setIsRepayOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  const [deleteLoanItem, setDeleteLoanItem] = useState<LoanResponse | null>(
    null,
  );
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const fetchLoans = useCallback(async () => {
    setLoading(true);

    try {
      const res = await getLoans();
      setLoans(res || []);
    } catch (error: unknown) {
      console.error(error);
      toast.error(getErrorMessage(error, getT().loan.couldNotLoadTheLoans));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      void fetchLoans();
    }, 0);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [fetchLoans]);

  const visibleLoans = useMemo(() => {
    if (viewMode === "active") {
      return loans.filter((loan) => !isCompletedLoan(loan));
    }

    if (viewMode === "completed") {
      return loans.filter((loan) => isCompletedLoan(loan));
    }

    return loans;
  }, [loans, viewMode]);

  const filteredLoans = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    if (!keyword) return visibleLoans;

    return visibleLoans.filter((loan) => {
      return `${loan.counterPartyName} ${loan.note || ""}`
        .toLowerCase()
        .includes(keyword);
    });
  }, [visibleLoans, searchTerm]);

  const summary = useMemo(() => {
    let totalLend = 0;
    let totalBorrow = 0;

    loans.forEach((loan) => {
      if (isCompletedLoan(loan)) return;

      const remaining = getRemainingPrincipal(loan);

      if (loan.isLending) {
        totalLend += remaining;
      } else {
        totalBorrow += remaining;
      }
    });

    return { totalLend, totalBorrow };
  }, [loans]);

  const handleEditClick = (loan: LoanResponse) => {
    setEditingLoan(loan);
    setIsEditOpen(true);
  };

  const handleOpenDetail = (loan: LoanResponse) => {
    setSelectedLoan(loan);
    setIsDetailOpen(true);
  };

  const handleOpenRepay = (loan: LoanResponse) => {
    setSelectedLoan(loan);
    setIsRepayOpen(true);
  };

  const handleOpenDeleteConfirm = (loan: LoanResponse) => {
    setDeleteLoanItem(loan);
    setIsConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteLoanItem) return;

    try {
      await deleteLoan(deleteLoanItem.id);

      toast.success(t.common.deleteSuccess);

      await fetchLoans();
    } catch (error: unknown) {
      console.error(error);
      toast.error(getErrorMessage(error, t.common.error));
    } finally {
      setIsConfirmOpen(false);
      setDeleteLoanItem(null);
    }
  };

  if (loading) return <LayoutSkeleton />;

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="mx-auto max-w-5xl space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:max-w-sm">
              <SearchInput
                value={searchTerm}
                onChange={setSearchTerm}
                placeholder={t.loan.searchLoan}
              />
            </div>

            <SegmentedControl
              label={t.loan.statusFilter}
              value={viewMode}
              options={[
                { value: "all", label: t.common.all },
                { value: "active", label: t.loan.active },
                { value: "completed", label: t.loan.completed },
              ]}
              onChange={setViewMode}
            />
          </div>

          <SummaryStrip
            items={[
              {
                label: t.loan.owedToYou,
                value: formatMoney(summary.totalLend, currency),
              },
              {
                label: t.loan.youOwe,
                value: formatMoney(summary.totalBorrow, currency),
              },
            ]}
          />

          <div className="panel overflow-hidden">
            <div>
              <ul className="divide-y divide-line">
                {filteredLoans.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-subtle"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(item)}
                      className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-left"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                        <DynamicIcon
                          name={item.isLending ? "HandHeart" : "HandCoins"}
                          size={18}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {item.counterPartyName || t.common.notFound}
                        </span>
                        <span className="block text-sm text-muted">
                          {item.isLending ? t.common.lend : t.common.borrow}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold">
                          {formatMoney(getRemainingPrincipal(item), item.currency)}
                        </span>
                        <span className="block text-sm text-muted">
                          {t.loan.remainingBalance}
                        </span>
                      </span>
                    </button>

                    <span className="ml-auto flex items-center">
                      {!isCompletedLoan(item) && (
                        <button
                          type="button"
                          onClick={() => handleOpenRepay(item)}
                          className="min-h-11 rounded-lg px-3 text-sm font-medium text-primary transition-colors hover:bg-primary-soft md:min-h-9"
                        >
                          {item.isLending ? t.loan.collect : t.loan.repay}
                        </button>
                      )}
                      <IconButton
                        label={t.common.edit}
                        onClick={() => handleEditClick(item)}
                      >
                        <Edit2 />
                      </IconButton>
                      <IconButton
                        label={t.common.delete}
                        danger
                        onClick={() => handleOpenDeleteConfirm(item)}
                      >
                        <Trash2 />
                      </IconButton>
                    </span>
                  </li>
                ))}
              </ul>

              {filteredLoans.length === 0 && (
                <div className="p-10 text-center text-muted font-medium">
                  {t.common.noData}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {isDetailOpen && selectedLoan && (
        <LoanDetailModal
          loan={selectedLoan}
          onClose={() => {
            setIsDetailOpen(false);
            setSelectedLoan(null);
          }}
        />
      )}

      {isRepayOpen && selectedLoan && (
        <RepayModal
          loan={selectedLoan}
          onClose={() => {
            setIsRepayOpen(false);
            setSelectedLoan(null);
          }}
          onSuccess={fetchLoans}
        />
      )}

      {isEditOpen && editingLoan && (
        <EditLoanModal
          key={editingLoan.id}
          loan={editingLoan}
          onClose={() => {
            setIsEditOpen(false);
            setEditingLoan(null);
          }}
          onSuccess={fetchLoans}
        />
      )}

      <ConfirmModal
        isOpen={isConfirmOpen}
        onClose={() => {
          setIsConfirmOpen(false);
          setDeleteLoanItem(null);
        }}
        onConfirm={handleConfirmDelete}
        title={t.loan.deleteLoan}
        description={fillText(t.loan.deleteTheLoan, deleteLoanItem?.counterPartyName || "")}
        confirmText={t.loan.deleteNow}
        cancelText={t.common.cancel2}
        variant="danger"
      />
    </Layout>
  );
}
