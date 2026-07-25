import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarClock,
  Edit2,
  Eye,
  EyeOff,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat2,
  Trash2,
  WalletCards,
} from "lucide-react";
import toast from "react-hot-toast";

import Layout from "../Layout";
import SearchInput from "../../components/Base/SearchInput";
import ConfirmModal from "../../components/Base/Modal";
import RecurringTransactionModal from "../../components/Transaction/RecurringTransactionModal";
import type { RecurringExpenseSubmitData } from "../../components/Transaction/RecurringExpenseForm";

import {
  createRecurringTransaction,
  deleteRecurringTransaction,
  getRecurringTransactions,
  setRecurringTransactionActive,
  updateRecurringTransaction,
} from "../../services/recurringTransactionService";

import { getCategories } from "../../services/categoriesService";
import { getAccounts } from "../../services/accountsService";

import {
  RecurringFrequency,
  type RecurringTransaction,
} from "../../types/recurringTransaction";

import type { Category } from "../../types/category";
import type { Account } from "../../types/account";

import { getErrorMessage } from "../../utils/getErrorMessage";

export default function RecurringTransactionsPage() {
  const [items, setItems] = useState<RecurringTransaction[]>([]);

  const [search, setSearch] = useState("");

  const [includeInactive, setIncludeInactive] = useState(false);

  const [loading, setLoading] = useState(true);
  const [metaLoading, setMetaLoading] = useState(true);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingItem, setEditingItem] = useState<RecurringTransaction | null>(
    null,
  );

  const [deleteTarget, setDeleteTarget] = useState<RecurringTransaction | null>(
    null,
  );

  const [deleting, setDeleting] = useState(false);

  const [changingActiveId, setChangingActiveId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const data = await getRecurringTransactions(includeInactive);

      setItems(data);
    } catch (error) {
      console.error("Load recurring transactions error:", error);

      setItems([]);

      toast.error(getErrorMessage(error, "Không thể tải khoản chi định kỳ."));
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  const loadMetaData = useCallback(async () => {
    setMetaLoading(true);

    try {
      const [categoryData, accountData] = await Promise.all([
        getCategories(),
        getAccounts(),
      ]);

      setCategories(Array.isArray(categoryData) ? categoryData : []);

      setAccounts(
        Array.isArray(accountData?.accounts) ? accountData.accounts : [],
      );
    } catch (error) {
      console.error("Load recurring transaction metadata error:", error);

      setCategories([]);
      setAccounts([]);

      toast.error(
        getErrorMessage(error, "Không thể tải danh mục hoặc tài khoản."),
      );
    } finally {
      setMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void loadMetaData();
  }, [loadMetaData]);

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi");

    if (!keyword) {
      return items;
    }

    return items.filter((item) => {
      return [
        item.name,
        item.accountName,
        item.categoryName,
        item.note ?? "",
      ].some((value) => value.toLocaleLowerCase("vi").includes(keyword));
    });
  }, [items, search]);

  const summary = useMemo(() => {
    const active = items.filter((item) => item.isActive).length;

    const reminders = items.filter(
      (item) => item.isActive && item.isReminderEnabled,
    ).length;

    const dueSoon = items.filter((item) => {
      if (!item.isActive) {
        return false;
      }

      const days = getDaysFromToday(item.nextOccurrenceDate);

      return days >= 0 && days <= 7;
    }).length;

    return {
      active,
      reminders,
      dueSoon,
    };
  }, [items]);

  const openCreateModal = () => {
    setEditingItem(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: RecurringTransaction) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = async (
    data: RecurringExpenseSubmitData,
    id?: number,
  ) => {
    if (id) {
      await updateRecurringTransaction(id, data);

      toast.success("Cập nhật khoản chi định kỳ thành công.");
    } else {
      await createRecurringTransaction(data);

      toast.success("Tạo khoản chi định kỳ thành công.");
    }

    await loadData();
  };

  const handleSetActive = async (item: RecurringTransaction) => {
    setChangingActiveId(item.id);

    try {
      await setRecurringTransactionActive(item.id, !item.isActive);

      toast.success(
        item.isActive
          ? "Đã tạm dừng khoản chi định kỳ."
          : "Đã kích hoạt khoản chi định kỳ.",
      );

      await loadData();
    } catch (error) {
      console.error("Change recurring active error:", error);

      toast.error(getErrorMessage(error, "Không thể thay đổi trạng thái."));
    } finally {
      setChangingActiveId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);

    try {
      await deleteRecurringTransaction(deleteTarget.id);

      toast.success("Đã xóa khoản chi định kỳ.");

      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error("Delete recurring transaction error:", error);

      toast.error(getErrorMessage(error, "Không thể xóa khoản chi định kỳ."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-3 pr-1 scroll-smooth">
        <div className="space-y-5">
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryCard
              icon={<Repeat2 size={18} />}
              label="Đang hoạt động"
              value={summary.active}
            />

            <SummaryCard
              icon={<Bell size={18} />}
              label="Đang bật nhắc"
              value={summary.reminders}
            />

            <SummaryCard
              icon={<CalendarClock size={18} />}
              label="Đến hạn trong 7 ngày"
              value={summary.dueSoon}
            />
          </section>

          <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Tìm theo tên, tài khoản hoặc danh mục"
              className="w-full max-w-md"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIncludeInactive((current) => !current)}
                aria-pressed={includeInactive}
                className={`inline-flex items-center justify-center gap-2 rounded-2xl
                border px-4 py-3 text-[10px] font-black uppercase tracking-wide
                transition-all active:scale-95 ${
                  includeInactive
                    ? "border-[#D6B56D] bg-[#D6B56D] text-[#263B2B]"
                    : "border-[#D6B56D]/35 bg-[#F4E7C5]/70 text-[#6F8F72] dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
                }`}
              >
                {includeInactive ? <EyeOff size={16} /> : <Eye size={16} />}

                {includeInactive ? "Ẩn khoản đã dừng" : "Hiện khoản đã dừng"}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center justify-center gap-2 rounded-2xl
                bg-[#C86B3C] px-5 py-3 text-xs font-black uppercase
                text-[#FFF4D8] shadow-[0_14px_32px_rgba(200,107,60,0.24)]
                transition-all hover:bg-[#9F4D2E] active:scale-95"
              >
                <Plus size={17} strokeWidth={3} />
                Thêm khoản định kỳ
              </button>
            </div>
          </section>

          {loading ? (
            <div className="py-20 text-center text-xs font-black uppercase text-[#6F8F72] animate-pulse dark:text-[#D6B56D]">
              Đang tải...
            </div>
          ) : filteredItems.length === 0 ? (
            <EmptyState onCreate={openCreateModal} />
          ) : (
            <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {filteredItems.map((item) => (
                <RecurringCard
                  key={item.id}
                  item={item}
                  changingActive={changingActiveId === item.id}
                  onEdit={openEditModal}
                  onToggleActive={handleSetActive}
                  onDelete={setDeleteTarget}
                />
              ))}
            </section>
          )}
        </div>

        <RecurringTransactionModal
          isOpen={isModalOpen}
          initialData={editingItem}
          categories={categories}
          accounts={accounts}
          defaultCurrency="VND"
          loading={metaLoading}
          onClose={closeModal}
          onMetaChange={loadMetaData}
          onSubmit={handleSubmit}
        />
        <ConfirmModal
          isOpen={deleteTarget !== null}
          onClose={() => {
            if (!deleting) {
              setDeleteTarget(null);
            }
          }}
          onConfirm={confirmDelete}
          title="Xóa khoản chi định kỳ"
          description={
            deleteTarget
              ? `Bạn có chắc muốn xóa vĩnh viễn khoản "${deleteTarget.name}" không?`
              : ""
          }
          confirmText={deleting ? "Đang xóa..." : "Xóa"}
          cancelText="Hủy"
          variant="danger"
        />
      </div>
    </Layout>
  );
}

function RecurringCard({
  item,
  changingActive,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  item: RecurringTransaction;
  changingActive: boolean;
  onEdit: (item: RecurringTransaction) => void;
  onToggleActive: (item: RecurringTransaction) => void | Promise<void>;
  onDelete: (item: RecurringTransaction) => void;
}) {
  const dueState = getDueState(item.nextOccurrenceDate);

  return (
    <article
      className={`relative overflow-hidden rounded-[2rem] border
      p-5 shadow-[0_14px_35px_rgba(38,59,43,0.06)]
      dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70 ${
        item.isActive
          ? "border-[#D6B56D]/40 bg-[#FFF9E8]/90"
          : "border-[#BFA66A]/25 bg-[#E8E2D1]/55 opacity-70"
      }`}
    >
      <div className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full bg-[#D6B56D]/14 blur-3xl" />

      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#C86B3C]/12 text-[#C86B3C]">
            <Repeat2 size={21} />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                {item.name}
              </h2>

              <StatusBadge active={item.isActive} />

              <ReminderBadge enabled={item.isReminderEnabled} />
            </div>

            <p className="mt-1 text-xl font-black text-[#C86B3C]">
              {formatMoney(item.amount, item.currency)}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="rounded-xl p-2 text-[#5F8A8B] transition-all
            hover:bg-[#5F8A8B] hover:text-[#FFF4D8]"
            title="Chỉnh sửa"
          >
            <Edit2 size={15} />
          </button>

          <button
            type="button"
            onClick={() => void onToggleActive(item)}
            disabled={changingActive}
            className={`rounded-xl p-2 transition-all disabled:opacity-50 ${
              item.isActive
                ? "text-[#9F7A2F] hover:bg-[#D6B56D] hover:text-[#263B2B]"
                : "text-[#6F8F72] hover:bg-[#6F8F72] hover:text-[#FFF4D8]"
            }`}
            title={item.isActive ? "Tạm dừng" : "Kích hoạt"}
          >
            {item.isActive ? (
              <PauseCircle size={15} />
            ) : (
              <PlayCircle size={15} />
            )}
          </button>

          <button
            type="button"
            onClick={() => onDelete(item)}
            className="rounded-xl p-2 text-[#C86B3C] transition-all
            hover:bg-[#C86B3C] hover:text-[#FFF4D8]"
            title="Xóa"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <div className="relative z-10 mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <InfoBox
          icon={<CalendarClock size={15} />}
          label="Lần tiếp theo"
          value={formatDate(item.nextOccurrenceDate)}
          subValue={dueState.label}
          accent={dueState.accent}
        />

        <InfoBox
          icon={<Repeat2 size={15} />}
          label="Chu kỳ"
          value={getFrequencyLabel(item.frequency, item.interval)}
        />

        <InfoBox
          icon={<WalletCards size={15} />}
          label="Tài khoản"
          value={item.accountName}
        />

        <InfoBox
          icon={<Repeat2 size={15} />}
          label="Danh mục"
          value={item.categoryName}
        />
      </div>

      {item.note && (
        <p className="relative z-10 mt-4 rounded-2xl bg-[#F4E7C5]/45 px-4 py-3 text-xs font-semibold leading-relaxed text-[#7A6F45] dark:bg-[#F4E7C5]/5 dark:text-[#F4E7C5]/55">
          {item.note}
        </p>
      )}
    </article>
  );
}

function SummaryCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div
      className="rounded-[1.5rem] border border-[#D6B56D]/35
      bg-[#FFF9E8]/85 p-4
      dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/65"
    >
      <div className="flex items-center gap-2 text-[#6F8F72] dark:text-[#D6B56D]">
        {icon}

        <p className="text-[10px] font-black uppercase tracking-wider">
          {label}
        </p>
      </div>

      <p className="mt-2 text-2xl font-black text-[#263B2B] dark:text-[#F4E7C5]">
        {value}
      </p>
    </div>
  );
}

function InfoBox({
  icon,
  label,
  value,
  subValue,
  accent = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  subValue?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[#D6B56D]/25 bg-[#F4E7C5]/45 p-3 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5">
      <div className="flex items-center gap-2 text-[#6F8F72] dark:text-[#D6B56D]">
        {icon}

        <p className="text-[9px] font-black uppercase tracking-wider">
          {label}
        </p>
      </div>

      <p className="mt-1 truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
        {value}
      </p>

      {subValue && (
        <p
          className={`mt-1 text-[10px] font-bold ${
            accent ? "text-[#C86B3C]" : "text-[#7A6F45] dark:text-[#F4E7C5]/45"
          }`}
        >
          {subValue}
        </p>
      )}
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-1 text-[8px] font-black uppercase ${
        active
          ? "bg-[#6F8F72]/14 text-[#6F8F72]"
          : "bg-[#BFA66A]/18 text-[#8B7645]"
      }`}
    >
      {active ? "Hoạt động" : "Đã dừng"}
    </span>
  );
}

function ReminderBadge({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[8px] font-black uppercase ${
        enabled
          ? "bg-[#5F8A8B]/14 text-[#5F8A8B]"
          : "bg-[#BFA66A]/15 text-[#8B7645]"
      }`}
    >
      {enabled ? <Bell size={10} /> : <BellOff size={10} />}

      {enabled ? "Có nhắc" : "Không nhắc"}
    </span>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[2rem] border border-[#D6B56D]/35 bg-[#FFF9E8]/80 px-5 py-16 text-center dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/60">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#F4E7C5]/70 text-[#6F8F72] dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]">
        <Repeat2 size={36} />
      </div>

      <h2 className="mt-4 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
        Chưa có khoản chi định kỳ
      </h2>

      <p className="mt-1 max-w-md text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/50">
        Thêm các khoản như tiền nhà, Internet, điện nước hoặc dịch vụ đăng ký để
        hệ thống theo dõi và nhắc đúng ngày.
      </p>

      <button
        type="button"
        onClick={onCreate}
        className="mt-5 rounded-2xl bg-[#C86B3C] px-6 py-3 text-xs font-black uppercase text-[#FFF4D8]"
      >
        Thêm khoản đầu tiên
      </button>
    </div>
  );
}

function getFrequencyLabel(frequency: number, interval: number): string {
  const prefix = interval === 1 ? "Mỗi" : `Mỗi ${interval}`;

  switch (frequency) {
    case RecurringFrequency.Daily:
      return `${prefix} ngày`;

    case RecurringFrequency.Weekly:
      return `${prefix} tuần`;

    case RecurringFrequency.Yearly:
      return `${prefix} năm`;

    case RecurringFrequency.Monthly:
    default:
      return `${prefix} tháng`;
  }
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  } catch {
    return `${Number(value || 0).toLocaleString("vi-VN")} ${currency}`;
  }
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("vi-VN");
}

function getDaysFromToday(value: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const target = new Date(`${value}T00:00:00`);

  if (Number.isNaN(target.getTime())) {
    return Number.POSITIVE_INFINITY;
  }

  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function getDueState(value: string): {
  label: string;
  accent: boolean;
} {
  const days = getDaysFromToday(value);

  if (!Number.isFinite(days)) {
    return {
      label: "",
      accent: false,
    };
  }

  if (days < 0) {
    return {
      label: `Quá hạn ${Math.abs(days)} ngày`,
      accent: true,
    };
  }

  if (days === 0) {
    return {
      label: "Đến hạn hôm nay",
      accent: true,
    };
  }

  if (days === 1) {
    return {
      label: "Đến hạn ngày mai",
      accent: true,
    };
  }

  return {
    label: `Còn ${days} ngày`,
    accent: days <= 7,
  };
}
