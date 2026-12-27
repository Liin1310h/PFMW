import { useTranslation } from "../../hook/useTranslation";
import { fillText } from "../../utils/i18n";
import ModalPortal from "../Base/ModalPortal";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import LayoutSkeleton from "../../pages/LayoutSkeleton";
import type { AdminUserDetailDto } from "../../types/admin";
import { getAdminUserById } from "../../services/admin/adminUserService";
import { formatDay, formatDayTime } from "../../utils/formatDate";

interface Props {
  userId: number;
  onClose: () => void;
}

function formatNumber(value?: number) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function formatDate(value?: string | null) {
  if (!value) return "--";
  return formatDay(value);
}

function formatDateTime(value?: string | null) {
  if (!value) return "--";
  return formatDayTime(value);
}

export default function AdminUserDetailModal({ userId, onClose }: Props) {
  const { t } = useTranslation();
  const [user, setUser] = useState<AdminUserDetailDto | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchDetail = async () => {
    setLoading(true);

    try {
      const res = await getAdminUserById(userId);
      setUser(res);
    } catch (error) {
      console.error(error);
      toast.error(t.admin.couldNotLoadTheUserDetails);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [userId]);

  return (
    <ModalPortal onClose={onClose}>
    <div className="absolute inset-0 flex items-center justify-center bg-scrim p-4">
      <div
        className="relative w-full max-w-lg max-h-[92vh] overflow-hidden rounded-xl bg-surface border border-line shadow-overlay flex flex-col"
      >

        {/* Header */}
        <div className="relative z-10 px-6 py-4 border-b border-line flex items-center justify-between">
          <p className="text-lg font-semibold">
            {t.admin.userDetails}
          </p>

          <button
            onClick={onClose}
            className="h-10 w-10 rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all flex items-center justify-center"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 flex-1 overflow-y-auto p-6 custom-scrollbar">
          {loading || !user ? (
            <LayoutSkeleton bare />
          ) : (
            <div>
              <h3 className="text-2xl font-semibold tracking-tight">
                {user.fullName}
              </h3>
              <p className="text-muted">{user.email}</p>

              <dl className="mt-5 divide-y divide-line border-t border-line">
                {[
                  [t.admin.role, user.role],
                  [t.common.status, user.isActive ? t.admin.active : t.admin.locked],
                  [t.common.accounts, formatNumber(user.accountCount)],
                  [t.common.transactions, formatNumber(user.transactionCount)],
                  [t.admin.budgets, formatNumber(user.budgetCount)],
                  [
                    t.nav.loan,
                    fillText(t.admin.open, formatNumber(user.loanCount), formatNumber(user.activeLoanCount)),
                  ],
                  [t.admin.created, formatDateTime(user.createdAt)],
                  [t.admin.lastSignIn, formatDateTime(user.lastLoginAt)],
                  [t.admin.lastTransaction, formatDate(user.lastTransactionDate)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-muted">{label}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
