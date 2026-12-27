import { recurrenceOptions } from "../../components/Transaction/recurrenceOptions";
import { useTranslation } from "../../hook/useTranslation";
import { fillText, getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Edit2,
  Eye,
  EyeOff,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";
import IconButton from "../../components/Base/IconButton";
import SummaryStrip from "../../components/Base/SummaryStrip";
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
import { formatDay } from "../../utils/formatDate";
import { formatMoney } from "../../utils/formatMoney";

export default function RecurringTransactionsPage() {
  const { t } = useTranslation();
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

      toast.error(getErrorMessage(error, getT().recurring.couldNotLoadTheRecurringPayments));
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
        getErrorMessage(error, getT().common.couldNotLoadCategoriesOrAccounts),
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

      toast.success(t.recurring.recurringPaymentUpdated);
    } else {
      await createRecurringTransaction(data);

      toast.success(t.recurring.recurringPaymentCreated);
    }

    await loadData();
  };

  const handleSetActive = async (item: RecurringTransaction) => {
    setChangingActiveId(item.id);

    try {
      await setRecurringTransactionActive(item.id, !item.isActive);

      toast.success(
        item.isActive
          ? t.recurring.recurringPaymentPaused
          : t.recurring.recurringPaymentActivated,
      );

      await loadData();
    } catch (error) {
      console.error("Change recurring active error:", error);

      toast.error(getErrorMessage(error, t.recurring.couldNotChangeTheStatus));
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

      toast.success(t.recurring.recurringPaymentDeleted);

      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error("Delete recurring transaction error:", error);

      toast.error(getErrorMessage(error, t.recurring.couldNotDeleteTheRecurringPayment));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-3 pr-1 scroll-smooth">
        <div className="space-y-5">
          <SummaryStrip
            items={[
              { label: t.common.active, value: summary.active },
              { label: t.recurring.remindersOn, value: summary.reminders },
              { label: t.recurring.dueWithin7Days, value: summary.dueSoon },
            ]}
          />

          <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t.recurring.searchByNameAccountOrCategory}
              className="w-full max-w-md"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIncludeInactive((current) => !current)}
                aria-pressed={includeInactive}
                className="btn-secondary flex-1 whitespace-nowrap"
              >
                {includeInactive ? <EyeOff size={16} /> : <Eye size={16} />}

                {includeInactive ? t.recurring.hidePaused : t.recurring.showPaused}
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary whitespace-nowrap"
              >
                <Plus size={17} strokeWidth={3} />
                {t.recurring.addPayment}
              </button>
            </div>
          </section>

          {loading ? (
            <div className="py-20 text-center text-sm font-medium text-muted animate-pulse">
              {t.common.loading}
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
          title={t.recurring.deleteRecurringPayment}
          description={
            deleteTarget
              ? fillText(t.recurring.permanentlyDelete, deleteTarget.name)
              : ""
          }
          confirmText={deleting ? t.common.deleting : t.common.delete2}
          cancelText={t.common.cancel2}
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
  const { t } = useTranslation();
  const dueState = getDueState(item.nextOccurrenceDate);

  return (
    <article className={`panel p-4 sm:p-5 ${item.isActive ? "" : "opacity-70"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{item.name}</h2>
          <p className="mt-0.5 text-xl font-semibold">
            {formatMoney(item.amount, item.currency)}
          </p>
        </div>

        <div className="-mr-2 -mt-1 flex shrink-0">
          <IconButton label={t.common.edit2} onClick={() => onEdit(item)}>
            <Edit2 />
          </IconButton>
          <IconButton
            label={item.isActive ? t.recurring.pause : t.recurring.activate}
            onClick={() => void onToggleActive(item)}
            disabled={changingActive}
          >
            {item.isActive ? <PauseCircle /> : <PlayCircle />}
          </IconButton>
          <IconButton label={t.common.delete2} danger onClick={() => onDelete(item)}>
            <Trash2 />
          </IconButton>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm">
        <dt className="text-muted">{t.recurring.nextTime}</dt>
        <dd className="text-right">
          {item.isActive ? (
            <>
              {formatDate(item.nextOccurrenceDate)}{" "}
              <span
                className={
                  dueState.overdue ? "font-medium text-danger" : "text-muted"
                }
              >
                ({dueState.label})
              </span>
            </>
          ) : (
            t.recurring.paused
          )}
        </dd>
        <dt className="text-muted">{t.recurring.repeats2}</dt>
        <dd className="text-right">
          {getFrequencyLabel(item.frequency, item.interval)}
          {item.isReminderEnabled ? t.recurring.remindersOn2 : t.recurring.noReminders}
        </dd>
        <dt className="text-muted">{t.quick.account}</dt>
        <dd className="truncate text-right">{item.accountName}</dd>
        <dt className="text-muted">{t.quick.category}</dt>
        <dd className="truncate text-right">{item.categoryName}</dd>
      </dl>

      {item.note && <p className="mt-3 text-sm text-muted">{item.note}</p>}
    </article>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-surface px-5 py-16 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-subtle text-muted">
        <Repeat2 size={36} />
      </div>

      <h2 className="mt-4 text-base font-semibold text-ink">
        {t.recurring.noRecurringPaymentsYet}
      </h2>

      <p className="mt-1 max-w-md text-sm font-medium text-muted">
        {t.recurring.addPaymentsSuchAsRentInternet}
      </p>

      <button
        type="button"
        onClick={onCreate}
        className="mt-5 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-on-primary"
      >
        {t.recurring.addTheFirstPayment}
      </button>
    </div>
  );
}

function getFrequencyLabel(frequency: number, interval: number): string {
  if (interval === 1) {
    const option = recurrenceOptions.find((item) => item.value === frequency);
    if (option) return option.label;
  }

  const prefix = fillText(getT().recurring.every2, interval);

  switch (frequency) {
    case RecurringFrequency.Daily:
      return fillText(getT().recurring.days, prefix);

    case RecurringFrequency.Weekly:
      return fillText(getT().recurring.weeks2, prefix);

    case RecurringFrequency.Yearly:
      return fillText(getT().recurring.years, prefix);

    case RecurringFrequency.Monthly:
    default:
      return fillText(getT().recurring.months, prefix);
  }
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return formatDay(date);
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

function getDueState(value: string): { label: string; overdue: boolean } {
  const days = getDaysFromToday(value);

  if (!Number.isFinite(days)) return { label: "", overdue: false };
  if (days < 0) {
    return { label: fillText(getT().recurring.daysOverdue, Math.abs(days)), overdue: true };
  }
  if (days === 0) return { label: getT().recurring.today, overdue: false };
  if (days === 1) return { label: getT().recurring.tomorrow, overdue: false };

  return { label: fillText(getT().recurring.inDays, days), overdue: false };
}
