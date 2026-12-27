import { useState, useEffect, useMemo } from "react";
import {
  Archive,
  ArrowLeftRight,
  Banknote,
  CreditCard,
  Edit2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import IconButton from "../Base/IconButton";
import {
  getAccounts,
  archiveAccount,
  restoreAccount,
  deleteAccount,
  getAccountDetail,
} from "../../services/accountsService";
import AddAccountModal from "./AddAccountModal";
import type { Account } from "../../types/account";
import ConfirmModal from "../Base/Modal";
import TransferModal from "./TransferModal";
import toast from "react-hot-toast";
import { useTranslation } from "../../hook/useTranslation";
import { formatMoney } from "../../utils/formatMoney";
import SearchInput from "../Base/SearchInput";
import AccountDetailModal from "./AccountDetailModal";
import { getErrorMessage } from "../../utils/getErrorMessage";

export default function AccountManager() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [archiveTargetId, setArchiveTargetId] = useState<number | null>(null);
  const [restoreTargetId, setRestoreTargetId] = useState<number | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [detailAccount, setDetailAccount] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [showTransferModal, setShowTransferModal] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const data = await getAccounts("VND", includeArchived);
      setAccounts(data.accounts);
      setTotalBalance(data.totalBalance);
    } catch (error) {
      console.error("Không thể tải danh sách tài khoản:", error);
      toast.error(t.common.couldNotLoadYourAccounts);
      setAccounts([]);
      setTotalBalance(0);
    } finally {
      setLoading(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) =>
      acc.name.toLowerCase().includes(searchQuery.toLowerCase()),
    );
  }, [accounts, searchQuery]);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => !account.isArchived),
    [accounts],
  );

  useEffect(() => {
    void loadAccounts();
  }, [includeArchived]);

  const openArchiveModal = (accountId: number) => {
    setArchiveTargetId(accountId);
    setIsArchiveModalOpen(true);
  };

  const confirmArchive = async () => {
    if (archiveTargetId === null) {
      return;
    }

    try {
      await archiveAccount(archiveTargetId);

      toast.success(t.account.accountArchived);
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, t.account.couldNotArchiveTheAccount));
    } finally {
      setIsArchiveModalOpen(false);
      setArchiveTargetId(null);
    }
  };

  const confirmRestore = async () => {
    if (restoreTargetId === null) {
      return;
    }

    try {
      await restoreAccount(restoreTargetId);

      toast.success(t.account.accountRestored);
      setRestoreTargetId(null);
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, t.account.couldNotRestoreTheAccount));
    }
  };

  const confirmDelete = async () => {
    if (deleteTargetId === null) {
      return;
    }

    try {
      await deleteAccount(deleteTargetId);

      toast.success(t.account.accountDeleted);
      setDeleteTargetId(null);
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, t.account.couldNotDeleteTheAccount));
    }
  };

  const openDetailModal = async (accountId: number) => {
    setDetailAccount(null);
    setDetailLoading(true);

    try {
      const data = await getAccountDetail(accountId);

      setDetailAccount(data);
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, t.account.couldNotLoadTheAccountDetails));
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="relative h-full w-full min-h-[calc(100vh-80px)] overflow-hidden">
      <div className="h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="mx-auto w-full max-w-5xl space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div>
              <p className="text-sm text-muted">{t.account.totalBalance}</p>
              <p className="text-3xl font-semibold tracking-tight">
                {formatMoney(totalBalance, "VND")}
              </p>
            </div>

            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setShowTransferModal(true)}
                disabled={activeAccounts.length < 2}
                title={
                  activeAccounts.length < 2
                    ? t.account.needTwo
                    : undefined
                }
                className="btn-secondary flex-1 whitespace-nowrap"
              >
                <ArrowLeftRight size={18} />
                {t.account.transferMoney}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedAccount(null);
                  setIsModalOpen(true);
                }}
                className="btn-primary flex-1 whitespace-nowrap"
              >
                <Plus size={18} />
                {t.account.addAccount}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={t.common.search}
              className="min-w-0 max-w-sm flex-1"
            />
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(event) => setIncludeArchived(event.target.checked)}
                className="size-4 accent-[rgb(var(--primary))]"
              />
              {t.account.archived}
            </label>
          </div>

          {/* CONTENT */}
          {loading ? (
            <div className="text-center py-20 font-semibold text-muted text-xs animate-pulse">
              {t.common.loading}
            </div>
          ) : (
            <div className="panel divide-y divide-line overflow-hidden">
              {filteredAccounts.length === 0 ? (
                <div className="flex flex-col items-center gap-4 text-center py-14 col-span-full">
                  <div
                    className="w-20 h-20 bg-subtle rounded-full flex items-center justify-center text-muted border border-line"
                  >
                    <CreditCard size={40} strokeWidth={1.4} />
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-ink">
                      {t.account.empty}
                    </p>

                    <p className="text-xs text-muted font-medium">
                      {t.account.managePrompt}
                    </p>
                  </div>

                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="mt-2 text-sm font-medium text-primary hover:text-primary underline underline-offset-4"
                  >
                    {t.account.addAccount}
                  </button>
                </div>
              ) : (
                filteredAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-subtle ${
                      acc.isArchived ? "opacity-60" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openDetailModal(acc.id)}
                      className="flex min-w-0 flex-1 basis-60 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex size-11 shrink-0 items-center justify-center rounded-lg text-primary ${
                          acc.logo
                            ? "border border-line bg-white"
                            : "bg-primary-soft"
                        }`}
                      >
                        {acc.type === "Bank" && acc.logo ? (
                          <img src={acc.logo} alt="" className="w-9" />
                        ) : acc.type === "Bank" ? (
                          <CreditCard size={20} />
                        ) : (
                          <Banknote size={20} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {acc.name}
                        </span>
                        <span className="block text-sm text-muted">
                          {acc.type === "Bank" ? t.account.bank : t.account.cash}
                          {acc.isArchived && ` · ${t.account.archived}`}
                        </span>
                      </span>
                      <span className="shrink-0 text-lg font-semibold">
                        {formatMoney(acc.balance, acc.currency)}
                      </span>
                    </button>

                    <span className="ml-auto flex">
                      <IconButton
                        label={t.account.editAccount}
                        onClick={() => {
                          setSelectedAccount(acc);
                          setIsModalOpen(true);
                        }}
                      >
                        <Edit2 />
                      </IconButton>
                      {acc.isArchived ? (
                        <IconButton
                          label={t.account.restoreAccount}
                          onClick={() => setRestoreTargetId(acc.id)}
                        >
                          <RotateCcw />
                        </IconButton>
                      ) : (
                        <IconButton
                          label={t.account.archiveAccount}
                          onClick={() => openArchiveModal(acc.id)}
                        >
                          <Archive />
                        </IconButton>
                      )}
                      <IconButton
                        label={t.account.deleteAccount2}
                        danger
                        onClick={() => setDeleteTargetId(acc.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. MODALS: Đặt bên ngoài thẻ chứa thanh cuộn, giúp chúng phủ toàn bộ khối thẻ cha mà không bị cuộn đi mất */}
      <AddAccountModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedAccount(null);
        }}
        onSuccess={async () => {
          setIsModalOpen(false);
          setSelectedAccount(null);
          await loadAccounts();
        }}
        initialData={selectedAccount}
      />

      <AccountDetailModal
        isOpen={!!detailAccount || detailLoading}
        account={detailAccount}
        loading={detailLoading}
        onClose={() => setDetailAccount(null)}
      />

      <ConfirmModal
        isOpen={isArchiveModalOpen}
        onClose={() => {
          setIsArchiveModalOpen(false);
          setArchiveTargetId(null);
        }}
        onConfirm={confirmArchive}
        title={t.account.archiveAccount}
        description={t.account.youCanNoLongerUseThis}
        confirmText={t.category.archive}
        cancelText={t.common.cancel}
        variant="primary"
      />

      <ConfirmModal
        isOpen={restoreTargetId !== null}
        onClose={() => setRestoreTargetId(null)}
        onConfirm={confirmRestore}
        title={t.account.restoreAccount}
        description={t.account.theAccountBecomesActiveAgainAnd}
        confirmText={t.category.restore}
        cancelText={t.common.cancel}
        variant="primary"
      />

      <ConfirmModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
        title={t.account.deleteAccount2}
        description={t.account.onlyAccountsWithoutTransactionsCanBe}
        confirmText={t.category.deleteForever}
        cancelText={t.common.cancel}
        variant="danger"
      />

      <TransferModal
        isOpen={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        accounts={activeAccounts}
        onSuccess={loadAccounts}
      />
    </div>
  );
}
