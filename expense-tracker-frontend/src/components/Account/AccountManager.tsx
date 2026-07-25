import { useState, useEffect, useMemo } from "react";
import {
  Plus,
  CreditCard,
  Banknote,
  Edit2,
  LayoutGrid,
  List,
  RefreshCw,
  Eye,
  EyeOff,
  Archive,
  RotateCcw,
  Trash2,
} from "lucide-react";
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
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const loadAccounts = async () => {
    setLoading(true);
    try {
      const data = await getAccounts("VND", includeArchived);
      setAccounts(data.accounts);
      setTotalBalance(data.totalBalance);
    } catch (error) {
      console.error("Không thể tải danh sách tài khoản:", error);
      toast.error("Không thể tải danh sách tài khoản");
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

      toast.success("Đã lưu trữ tài khoản.");
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, "Không thể lưu trữ tài khoản."));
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

      toast.success("Đã khôi phục tài khoản.");
      setRestoreTargetId(null);
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, "Không thể khôi phục tài khoản."));
    }
  };

  const confirmDelete = async () => {
    if (deleteTargetId === null) {
      return;
    }

    try {
      await deleteAccount(deleteTargetId);

      toast.success("Đã xóa tài khoản.");
      setDeleteTargetId(null);
      await loadAccounts();
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, "Không thể xóa tài khoản."));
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

      toast.error(getErrorMessage(error, "Không thể tải chi tiết tài khoản."));
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="relative h-full w-full min-h-[calc(100vh-80px)] overflow-hidden">
      <div className="h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="w-full max-w-full space-y-6 animate-in fade-in duration-700">
          {/* HEADER */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 px-2">
            <div className="flex w-full items-center justify-between gap-3">
              {/* SEARCH */}
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder={t.common.search}
                className="flex-1 min-w-0 max-w-sm"
              />

              <div className="px-2 hidden sm:block">
                <p className="text-xs font-bold text-[#6F8F72] dark:text-[#D6B56D]">
                  Tổng số dư
                </p>

                <p className="text-xl font-black text-[#263B2B] dark:text-[#F4E7C5]">
                  {formatMoney(totalBalance, "VND")}
                </p>
              </div>

              {/* RIGHT */}
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIncludeArchived((current) => !current)}
                  aria-pressed={includeArchived}
                  title={
                    includeArchived
                      ? "Ẩn tài khoản đã lưu trữ"
                      : "Hiện tài khoản đã lưu trữ"
                  }
                  className={`p-3 rounded-[1.2rem] border transition-all active:scale-95 ${
                    includeArchived
                      ? "border-[#D6B56D] bg-[#D6B56D] text-[#263B2B]"
                      : "border-[#D6B56D]/35 bg-[#F4E7C5]/70 text-[#6F8F72] hover:text-[#C86B3C] dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
                  }`}
                >
                  {includeArchived ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>

                {/* VIEW MODE */}
                <div
                  className="hidden md:flex bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10
                  p-1 rounded-[1.2rem]
                  border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10"
                >
                  <button
                    onClick={() => setViewMode("grid")}
                    className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                      viewMode === "grid"
                        ? "bg-[#263B2B] dark:bg-[#F4E7C5] text-[#F4E7C5] dark:text-[#263B2B] shadow-sm"
                        : "text-[#6F8F72] dark:text-[#D6B56D] hover:text-[#C86B3C] dark:hover:text-[#F4E7C5]"
                    }`}
                  >
                    <LayoutGrid size={18} />
                  </button>

                  <button
                    onClick={() => setViewMode("list")}
                    className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                      viewMode === "list"
                        ? "bg-[#263B2B] dark:bg-[#F4E7C5] text-[#F4E7C5] dark:text-[#263B2B] shadow-sm"
                        : "text-[#6F8F72] dark:text-[#D6B56D] hover:text-[#C86B3C] dark:hover:text-[#F4E7C5]"
                    }`}
                  >
                    <List size={18} />
                  </button>
                </div>

                {/* ADD */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAccount(null);
                    setIsModalOpen(true);
                  }}
                  className="bg-[#C86B3C] hover:bg-[#9F4D2E]
                  text-[#FFF4D8] p-3.5 rounded-[1.2rem]
                  shadow-[0_14px_32px_rgba(200,107,60,0.25)]
                  active:scale-95 transition-all"
                >
                  <Plus size={20} strokeWidth={3} />
                </button>

                {/* TRANSFER */}
                <button
                  type="button"
                  onClick={() => {
                    if (activeAccounts.length < 2) {
                      toast.error(
                        "Cần ít nhất hai tài khoản hoạt động để chuyển tiền.",
                      );
                      return;
                    }

                    setShowTransferModal(true);
                  }}
                  disabled={activeAccounts.length < 2}
                  title={
                    activeAccounts.length < 2
                      ? "Cần ít nhất hai tài khoản"
                      : "Chuyển tiền giữa các tài khoản"
                  }
                  className="bg-[#6F8F72] hover:bg-[#55745A]
                  text-[#FFF4D8] p-3.5 rounded-[1.2rem]
                  shadow-[0_14px_32px_rgba(111,143,114,0.25)]
                  active:scale-95 transition-all
                  disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RefreshCw size={20} strokeWidth={3} />
                </button>
              </div>
            </div>
          </div>

          {/* TỔNG SỐ DƯ (Mobile) */}
          <div className="px-2 sm:hidden block">
            <p className="text-xs font-bold text-[#6F8F72] dark:text-[#D6B56D]">
              Tổng số dư
            </p>
            <p className="text-xl font-black text-[#263B2B] dark:text-[#F4E7C5]">
              {formatMoney(totalBalance, "VND")}
            </p>
          </div>

          {/* CONTENT */}
          {loading ? (
            <div className="text-center py-20 font-black text-[#6F8F72] dark:text-[#D6B56D] uppercase text-xs animate-pulse">
              {t.common.loading}
            </div>
          ) : (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 px-1"
                  : "flex flex-col gap-3 px-1"
              }
            >
              {filteredAccounts.length === 0 ? (
                <div className="flex flex-col items-center gap-4 text-center py-14 col-span-full">
                  <div
                    className="w-20 h-20
                    bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10
                    rounded-full flex items-center justify-center
                    text-[#6F8F72] dark:text-[#D6B56D]
                    border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10"
                  >
                    <CreditCard size={40} strokeWidth={1.4} />
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                      {t.account.empty}
                    </p>

                    <p className="text-[10px] text-[#6F8F72] dark:text-[#D6B56D] uppercase tracking-widest font-bold">
                      {t.account.managePrompt}
                    </p>
                  </div>

                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="mt-2 text-xs font-black text-[#C86B3C]
                    hover:text-[#9F4D2E] underline underline-offset-4"
                  >
                    {t.account.addAccount}
                  </button>
                </div>
              ) : (
                filteredAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className={`group relative
                    bg-[#FFF9E8]/90 dark:bg-[#263B2B]/70
                    border border-[#D6B56D]/40 dark:border-[#F4E7C5]/10
                    shadow-[0_14px_35px_rgba(38,59,43,0.06)]
                    transition-all duration-300
                    hover:shadow-[0_20px_50px_rgba(38,59,43,0.13)]
                    ${
                      viewMode === "grid"
                        ? "flex flex-col items-center text-center p-5 rounded-[2.2rem] hover:-translate-y-2"
                        : "flex flex-row items-center justify-between p-4 rounded-[1.5rem]"
                    } ${acc.isArchived ? "opacity-60" : ""}`}
                  >
                    <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-[#D6B56D]/14 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity" />

                    {/* INFO */}
                    <div
                      className={`relative z-10 flex items-center ${
                        viewMode === "grid"
                          ? "flex-col gap-4"
                          : "flex-row gap-4 flex-1 min-w-0"
                      }`}
                    >
                      {/* ICON */}
                      <div
                        className={`rounded-[1.5rem] flex items-center justify-center shrink-0 transition-transform group-hover:scale-110
                        ${viewMode === "grid" ? "w-16 h-16" : "w-12 h-12"}`}
                        style={{
                          backgroundColor:
                            acc.type === "Bank"
                              ? "#ffffff"
                              : acc.color || "#6F8F72",
                          boxShadow:
                            acc.type === "Bank"
                              ? "inset 0 0 0 1px rgba(214,181,109,0.55)"
                              : `0 8px 20px ${acc.color || "#6F8F72"}33`,
                        }}
                      >
                        {acc.type === "Bank" ? (
                          acc.logo ? (
                            <img
                              src={acc.logo}
                              alt={acc.name}
                              className="w-10 h-auto object-contain"
                            />
                          ) : (
                            <CreditCard
                              size={viewMode === "grid" ? 28 : 22}
                              className="text-[#5F8A8B]"
                            />
                          )
                        ) : (
                          <Banknote
                            size={viewMode === "grid" ? 28 : 22}
                            className="text-white"
                          />
                        )}
                      </div>

                      {/* TEXT */}
                      <div
                        className={
                          viewMode === "grid" ? "space-y-1" : "min-w-0"
                        }
                      >
                        <h4 className="text-[13px] font-black text-[#263B2B] dark:text-[#F4E7C5] uppercase tracking-tight truncate">
                          {acc.name}
                        </h4>

                        <p className="text-[9px] text-[#6F8F72] dark:text-[#D6B56D] font-bold uppercase tracking-widest opacity-80">
                          {acc.type === "Bank"
                            ? t.account.bank
                            : t.account.cash}
                        </p>

                        {acc.isArchived && (
                          <p className="mt-1 text-[9px] font-black uppercase text-[#8B7A4B]">
                            Đã lưu trữ
                          </p>
                        )}
                      </div>
                    </div>

                    {/* BALANCE */}
                    <div
                      className={`relative z-10 ${
                        viewMode === "grid" ? "mt-4 text-center" : "text-right"
                      }`}
                    >
                      <p className="text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                        {formatMoney(acc.balance, acc.currency)}
                      </p>
                    </div>

                    {/* ACTION */}
                    <div
                      className={`relative z-10 flex gap-2 transition-all duration-300 ${
                        viewMode === "grid"
                          ? "mt-3 opacity-0 group-hover:opacity-100"
                          : "ml-4"
                      }`}
                    >
                      <button
                        onClick={() => openDetailModal(acc.id)}
                        title={t.account.viewDetails}
                        className="p-2 bg-[#5F8A8B]/12 dark:bg-[#5F8A8B]/20
                        text-[#5F8A8B] rounded-xl
                        hover:bg-[#5F8A8B] hover:text-[#FFF4D8]
                        transition-all active:scale-95"
                      >
                        <Eye size={12} />
                      </button>
                      <button
                        onClick={() => {
                          setSelectedAccount(acc);
                          setIsModalOpen(true);
                        }}
                        title={t.account.editAccount}
                        className="p-2 bg-[#5F8A8B]/12 dark:bg-[#5F8A8B]/20
                        text-[#5F8A8B] rounded-xl
                        hover:bg-[#5F8A8B] hover:text-[#FFF4D8]
                        transition-all active:scale-95"
                      >
                        <Edit2 size={12} />
                      </button>

                      {acc.isArchived ? (
                        <button
                          type="button"
                          onClick={() => setRestoreTargetId(acc.id)}
                          title="Khôi phục tài khoản"
                          className="p-2 bg-[#6F8F72]/12 dark:bg-[#6F8F72]/20
                          text-[#6F8F72] rounded-xl
                          hover:bg-[#6F8F72] hover:text-[#FFF4D8]
                          transition-all active:scale-95"
                        >
                          <RotateCcw size={12} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openArchiveModal(acc.id)}
                          title="Lưu trữ tài khoản"
                          className="p-2 bg-[#C86B3C]/12 dark:bg-[#C86B3C]/20
                          text-[#C86B3C] rounded-xl
                          hover:bg-[#C86B3C] hover:text-[#FFF4D8]
                          transition-all active:scale-95"
                        >
                          <Archive size={12} />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(acc.id)}
                        title="Xóa tài khoản"
                        className="p-2 bg-[#C86B3C]/12 dark:bg-[#C86B3C]/20
                        text-[#C86B3C] rounded-xl
                        hover:bg-[#C86B3C] hover:text-[#FFF4D8]
                        transition-all active:scale-95"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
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
        title="Lưu trữ tài khoản"
        description="Tài khoản sẽ không thể được sử dụng cho giao dịch mới nhưng lịch sử giao dịch vẫn được giữ lại."
        confirmText="Lưu trữ"
        cancelText={t.common.cancel}
        variant="danger"
      />

      <ConfirmModal
        isOpen={restoreTargetId !== null}
        onClose={() => setRestoreTargetId(null)}
        onConfirm={confirmRestore}
        title="Khôi phục tài khoản"
        description="Tài khoản sẽ hoạt động trở lại và có thể được sử dụng cho giao dịch mới."
        confirmText="Khôi phục"
        cancelText={t.common.cancel}
        variant="primary"
      />

      <ConfirmModal
        isOpen={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
        title="Xóa tài khoản"
        description="Chỉ tài khoản chưa phát sinh giao dịch mới có thể xóa vĩnh viễn. Tài khoản đã có giao dịch cần được lưu trữ."
        confirmText="Xóa vĩnh viễn"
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
