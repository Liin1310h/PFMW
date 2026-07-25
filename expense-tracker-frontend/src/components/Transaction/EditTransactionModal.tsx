import {
  type ComponentProps,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Loader2, RotateCcw, X } from "lucide-react";
import toast from "react-hot-toast";

import TransactionForm, {
  type TransactionFormSubmitData,
} from "./TransactionForm";

import { getAccountDetail, getAccounts } from "../../services/accountsService";
import { getCategories } from "../../services/categoriesService";
import { updateTransaction } from "../../services/transactionsService";

import { useTranslation } from "../../hook/useTranslation";

import type { Account } from "../../types/account";
import type { Category } from "../../types/category";
import {
  ForecastTreatment,
  TransactionType,
  type ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";
import { getErrorMessage } from "../../utils/getErrorMessage";

type TransactionFormInitialData = NonNullable<
  ComponentProps<typeof TransactionForm>["initialData"]
>;

type EditTransactionData = TransactionFormInitialData & {
  id: number;
  forecastTreatment?: ForecastTreatmentValue;
};

interface EditTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactionData: EditTransactionData | null;
  onSuccess: () => void | Promise<void>;
}

export default function EditTransactionModal({
  isOpen,
  onClose,
  transactionData,
  onSuccess,
}: EditTransactionModalProps) {
  const { t } = useTranslation();

  const [loading, setLoading] = useState(false);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  /*
   * Modal được portal vào vùng main của Layout.
   * Layout cần có một phần tử:
   * <main id="layout-main" className="relative ...">
   */
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const transactionId = transactionData?.id ?? null;

  const transactionAccountId = useMemo(
    () =>
      transactionData?.fromAccountId ?? transactionData?.toAccountId ?? null,
    [transactionData?.fromAccountId, transactionData?.toAccountId],
  );

  const loadMetaData = useCallback(async () => {
    if (!transactionId) {
      return;
    }

    setMetaLoading(true);
    setMetaError(null);

    try {
      /*
       * Khi sửa giao dịch cần lấy cả danh mục đã lưu trữ,
       * vì giao dịch cũ có thể đang tham chiếu tới danh mục đó.
       */
      const [categoryData, accountResponse] = await Promise.all([
        getCategories(true),
        getAccounts(),
      ]);

      const normalizedCategories = Array.isArray(categoryData)
        ? categoryData
        : [];

      /*
       * getAccounts() trả về:
       * {
       *   accounts: Account[],
       *   totalBalance: number
       * }
       *
       * Không được truyền cả object này vào TransactionForm.
       */
      let normalizedAccounts: Account[] = Array.isArray(accountResponse)
        ? accountResponse
        : Array.isArray(accountResponse?.accounts)
          ? accountResponse.accounts
          : [];

      /*
       * Danh sách getAccounts() chỉ lấy tài khoản đang hoạt động.
       * Giao dịch cũ có thể thuộc một tài khoản đã lưu trữ,
       * nên lấy thêm chi tiết tài khoản đó và ghép vào danh sách.
       */
      if (
        transactionAccountId &&
        !normalizedAccounts.some(
          (account) => account.id === transactionAccountId,
        )
      ) {
        try {
          const archivedAccount = await getAccountDetail(transactionAccountId);

          if (
            archivedAccount &&
            !normalizedAccounts.some(
              (account) => account.id === archivedAccount.id,
            )
          ) {
            normalizedAccounts = [
              ...normalizedAccounts,
              archivedAccount as Account,
            ];
          }
        } catch (error) {
          console.warn("Không thể tải tài khoản cũ của giao dịch:", error);
        }
      }

      setCategories(normalizedCategories);
      setAccounts(normalizedAccounts);
    } catch (error) {
      console.error("Load transaction metadata error:", error);

      const message = getErrorMessage(
        error,
        "Không thể tải danh mục hoặc tài khoản.",
      );

      setCategories([]);
      setAccounts([]);
      setMetaError(message);

      toast.error(message);
    } finally {
      setMetaLoading(false);
    }
  }, [transactionAccountId, transactionId]);

  useEffect(() => {
    if (!isOpen || !transactionData) {
      return;
    }

    void loadMetaData();
  }, [isOpen, transactionData, loadMetaData]);

  useEffect(() => {
    if (!isOpen) {
      setPortalTarget(null);
      return;
    }

    const target = document.getElementById("layout-main");

    if (!target) {
      console.error(
        'Không tìm thấy #layout-main. Hãy thêm id="layout-main" vào thẻ main của Layout.',
      );
      return;
    }

    const previousPosition = target.style.position;
    const previousOverflow = target.style.overflow;

    if (window.getComputedStyle(target).position === "static") {
      target.style.position = "relative";
    }

    target.style.overflow = "hidden";
    setPortalTarget(target);

    return () => {
      target.style.position = previousPosition;
      target.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen || !transactionData || !portalTarget) {
    return null;
  }

  const handleUpdate = async (payload: TransactionFormSubmitData) => {
    if (loading) {
      return;
    }

    setLoading(true);

    try {
      /*
       * Chỉ gửi các field backend TransactionService cho phép sửa.
       * Không spread toàn bộ payload vì TransactionForm còn có dữ liệu loan
       * và các field chỉ phục vụ giao diện.
       */
      const updatePayload = {
        accountId: payload.accountId,
        amount: payload.amount,
        currency: payload.currency,
        type: payload.type,

        userCategoryId: payload.userCategoryId,

        note: payload.note?.trim() || null,

        /*
         * Giữ nguyên chuỗi ngày do TransactionForm trả về.
         * Không dùng new Date(...).toISOString() để tránh tự chuyển timezone
         * thêm một lần trước khi backend chuẩn hóa giờ Việt Nam.
         */
        transactionDate: payload.transactionFromDate,

        forecastTreatment:
          payload.type === TransactionType.Expense
            ? (payload.forecastTreatment ?? ForecastTreatment.Normal)
            : ForecastTreatment.Normal,

        /*
         * TransactionForm quy ước:
         * undefined/null: tùy service có thể giữ nguyên;
         * []: xóa toàn bộ;
         * có danh sách: đồng bộ theo danh sách.
         *
         * Ở đây giữ đúng dữ liệu form gửi lên.
         */
        imageUrls: payload.imageUrls,
      };

      await updateTransaction(transactionData.id, updatePayload);

      toast.success(t.transaction.successChange);

      await onSuccess();
      onClose();
    } catch (error) {
      console.error(t.transaction.errorChange, error);

      toast.error(getErrorMessage(error, t.transaction.errorChange));
    } finally {
      setLoading(false);
    }
  };

  const handleOverlayClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && !loading) {
      onClose();
    }
  };

  return createPortal(
    <div
      className="absolute inset-0 z-[100] flex items-end
      justify-center overflow-y-auto
      bg-[#263B2B]/72 p-0 backdrop-blur-md
      animate-in fade-in duration-300
      sm:items-center sm:p-4"
      onClick={handleOverlayClick}
    >
      <div
        className="relative flex max-h-full w-full min-w-0
        flex-col overflow-hidden rounded-t-[2rem]
        border border-[#D6B56D]/45
        bg-[#FFF9E8]
        shadow-[0_30px_90px_rgba(0,0,0,0.32)]
        dark:border-[#F4E7C5]/10 dark:bg-[#1F2E24]
        sm:max-h-[calc(100%_-_2rem)] sm:max-w-4xl
        sm:rounded-[2rem]"
      >
        {/* Header */}
        <div
          className="z-20 flex shrink-0 items-center
          justify-between border-b border-[#D6B56D]/35
          bg-[#FFF9E8]/90 px-4 py-3
          text-[#263B2B] backdrop-blur-md
          dark:border-[#F4E7C5]/10
          dark:bg-[#1F2E24]/90 dark:text-[#F4E7C5]"
        >
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#6F8F72] dark:text-[#D6B56D]">
              Giao dịch #{transactionData.id}
            </p>

            <h2 className="mt-0.5 text-lg font-black uppercase tracking-tight">
              {t.transaction.update}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="flex h-10 w-10 items-center justify-center
            rounded-2xl bg-[#F4E7C5]/70
            text-[#263B2B] transition-all
            hover:bg-[#C86B3C] hover:text-[#FFF4D8]
            active:scale-95
            disabled:cursor-not-allowed disabled:opacity-50
            dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]
            dark:hover:bg-[#C86B3C]"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 custom-scrollbar">
          {metaLoading ? (
            <div
              className="flex min-h-64 flex-col items-center
              justify-center gap-3 text-[#6F8F72]"
            >
              <Loader2 size={28} className="animate-spin" />

              <p className="text-xs font-black uppercase tracking-wider">
                Đang tải dữ liệu giao dịch...
              </p>
            </div>
          ) : metaError ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-4 px-4 text-center">
              <p className="max-w-md text-sm font-bold text-[#C86B3C]">
                {metaError}
              </p>

              <button
                type="button"
                onClick={() => void loadMetaData()}
                className="inline-flex items-center gap-2 rounded-2xl
                bg-[#6F8F72] px-4 py-3
                text-xs font-black uppercase tracking-wider
                text-[#FFF4D8] transition-all
                hover:bg-[#55745A] active:scale-95"
              >
                <RotateCcw size={16} />
                Tải lại
              </button>
            </div>
          ) : accounts.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-bold text-[#C86B3C]">
                Không tìm thấy tài khoản của giao dịch.
              </p>
            </div>
          ) : (
            <TransactionForm
              key={transactionData.id}
              categories={categories}
              accounts={accounts}
              onMetaChange={loadMetaData}
              onSubmit={handleUpdate}
              loading={loading}
              initialData={{
                ...transactionData,
                forecastTreatment:
                  transactionData.forecastTreatment ?? ForecastTreatment.Normal,
              }}
              isEdit
            />
          )}
        </div>
      </div>
    </div>,
    portalTarget,
  );
}
