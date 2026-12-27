import { useTranslation } from "../../hook/useTranslation";
import IconButton from "../../components/Base/IconButton";
import { useEffect, useState } from "react";
import {
  Shield,
  ShieldCheck,
  Search,
  UserX,
  UserCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Layout from "../Layout";
import toast from "react-hot-toast";
import LayoutSkeleton from "../LayoutSkeleton";
import type {
  AdminUserListItemDto,
  AdminUserQueryDto,
} from "../../types/admin";
import {
  getAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "../../services/admin/adminUserService";
import AdminUserDetailModal from "../../components/Admin/AdminUserDetailModal";
import { formatDay } from "../../utils/formatDate";

function formatDate(value?: string | null) {
  if (!value) return "--";
  return formatDay(value);
}

export default function AdminUsersPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "Admin" | "User">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "locked">(
    "all",
  );
  const [sortBy, setSortBy] =
    useState<AdminUserQueryDto["sortBy"]>("createdAt");
  const [sortDirection, setSortDirection] =
    useState<AdminUserQueryDto["sortDirection"]>("desc");

  const [users, setUsers] = useState<AdminUserListItemDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const fetchUsers = async (targetPage = page) => {
    setLoading(true);

    try {
      const isActive =
        statusFilter === "active"
          ? true
          : statusFilter === "locked"
            ? false
            : undefined;

      const res = await getAdminUsers({
        search: search.trim() || undefined,
        role: roleFilter,
        isActive,
        sortBy,
        sortDirection,
        page: targetPage,
        pageSize,
      });

      setUsers(res.items || []);
      setTotalCount(res.totalCount || 0);
      setPage(res.page || targetPage);
      setPageSize(res.pageSize || pageSize);
      setTotalPages(res.totalPages || 1);
    } catch (error) {
      console.error(error);
      toast.error(t.admin.couldNotLoadTheUsers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      fetchUsers(1);
    }, 300);

    return () => clearTimeout(timeout);
  }, [search, roleFilter, statusFilter, sortBy, sortDirection, pageSize]);

  const handleToggleStatus = async (user: AdminUserListItemDto) => {
    try {
      setActionLoadingId(user.id);

      await updateAdminUserStatus(user.id, {
        isActive: !user.isActive,
      });

      toast.success(t.admin.statusUpdated);
      fetchUsers(page);
    } catch (error) {
      console.error(error);
      toast.error(t.admin.couldNotUpdateTheStatus);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleRole = async (user: AdminUserListItemDto) => {
    try {
      setActionLoadingId(user.id);

      await updateAdminUserRole(user.id, {
        role: user.role === "Admin" ? "User" : "Admin",
      });

      toast.success(t.admin.roleUpdated);
      fetchUsers(page);
    } catch (error) {
      console.error(error);
      toast.error(t.admin.couldNotUpdateTheRole);
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <Layout mode="admin">
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="space-y-5">
          {/* Tools */}
          <div className="relative overflow-hidden">

            <div className="relative z-10 grid grid-cols-1 xl:grid-cols-[1.5fr_.7fr_.7fr_.9fr_.5fr] gap-3">
              <div className="relative">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.admin.searchByNameOrEmail}
                  className="field pl-11"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as "all" | "Admin" | "User")
                }
                className="field"
              >
                <option value="all">{t.admin.allRoles}</option>
                <option value="Admin">Admin</option>
                <option value="User">User</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | "active" | "locked")
                }
                className="field"
              >
                <option value="all">{t.admin.allStatuses}</option>
                <option value="active">{t.common.active}</option>
                <option value="locked">{t.admin.locked}</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as AdminUserQueryDto["sortBy"])
                }
                className="field"
              >
                <option value="createdAt">{t.admin.created}</option>
                <option value="lastLoginAt">{t.admin.lastSignIn}</option>
                <option value="transactionCount">{t.common.transactions2}</option>
                <option value="accountCount">{t.admin.numberOfAccounts}</option>
                <option value="loanCount">{t.admin.numberOfLoans}</option>
                <option value="fullName">{t.admin.fullName}</option>
                <option value="email">Email</option>
              </select>

              <button
                onClick={() =>
                  setSortDirection(sortDirection === "asc" ? "desc" : "asc")
                }
                className="btn-secondary"
              >
                {sortDirection === "asc" ? t.admin.ascending : t.admin.descending}
              </button>
            </div>
          </div>

          {loading ? (
            <LayoutSkeleton bare />
          ) : (
            <div
              className="relative overflow-hidden rounded-xl border border-line bg-surface"
            >
              <div
                className="relative z-10 hidden lg:grid grid-cols-[1.2fr_1fr_.7fr_.7fr_.7fr_.7fr_1fr] gap-4 px-5 py-4 text-xs text-muted font-semibold border-b border-line bg-subtle"
              >
                <span>{t.admin.users}</span>
                <span>{t.admin.active}</span>
                <span>{t.admin.role}</span>
                <span>{t.common.status}</span>
                <span>{t.admin.created}</span>
                <span>{t.admin.signedIn}</span>
                <span className="text-right">{t.admin.actions}</span>
              </div>

              <div className="relative z-10 divide-y divide-line">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="px-4 lg:px-5 py-4 hover:bg-subtle transition-colors"
                  >
                    {/* Desktop */}
                    <div
                      className="hidden lg:grid grid-cols-[1.2fr_1fr_.7fr_.7fr_.7fr_.7fr_1fr] gap-4 items-center"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-ink truncate">
                          {user.fullName}
                        </p>

                        <p className="text-sm text-muted truncate">
                          {user.email}
                        </p>
                      </div>

                      <div className="text-sm">
                        <p className="font-semibold text-ink">
                          {user.transactionCount} {t.admin.transactions}
                        </p>

                        <p className="text-muted font-normal">
                          {user.accountCount} {t.admin.accounts} {user.loanCount} {t.admin.loans}
                        </p>
                      </div>

                      <div>
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                            user.role === "Admin"
                              ? "bg-primary-soft text-muted "
                              : "bg-subtle text-muted  "
                          }`}
                        >
                          {user.role}
                        </span>
                      </div>

                      <div>
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                            user.isActive
                              ? "bg-primary-soft text-muted "
                              : "bg-danger-soft text-danger"
                          }`}
                        >
                          {user.isActive ? t.admin.active : t.admin.locked}
                        </span>
                      </div>

                      <div className="text-sm text-muted font-medium">
                        {formatDate(user.createdAt)}
                      </div>

                      <div className="text-sm text-muted font-medium">
                        {formatDate(user.lastLoginAt)}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setSelectedUserId(user.id)}
                          title={t.account.viewDetails}
                          className="p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink transition-all"
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          onClick={() => handleToggleRole(user)}
                          disabled={actionLoadingId === user.id}
                          className="p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink disabled:opacity-50 transition-all"
                        >
                          {user.role === "Admin" ? (
                            <ShieldCheck size={16} />
                          ) : (
                            <Shield size={16} />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(user)}
                          disabled={actionLoadingId === user.id}
                          title={
                            user.isActive
                              ? t.admin.lockAccount
                              : t.admin.unlockAccount
                          }
                          className="p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {user.isActive ? (
                            <UserX size={16} />
                          ) : (
                            <UserCheck size={16} />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Mobile */}
                    <div className="lg:hidden space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-ink truncate">
                            {user.fullName}
                          </p>

                          <p className="text-sm text-muted truncate">
                            {user.email}
                          </p>

                          <p className="mt-1 text-sm font-medium text-muted">
                            {user.transactionCount} {t.admin.transactions}
                          </p>
                        </div>

                        <div className="flex gap-2 shrink-0">
                          <IconButton
                            label={t.account.viewDetails}
                            onClick={() => setSelectedUserId(user.id)}
                          >
                            <Eye />
                          </IconButton>
                          <IconButton
                            label={
                              user.isActive ? t.admin.lockAccount : t.admin.unlockAccount
                            }
                            onClick={() => void handleToggleStatus(user)}
                            disabled={actionLoadingId === user.id}
                          >
                            {user.isActive ? <UserX /> : <UserCheck />}
                          </IconButton>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {!users.length && (
                  <div className="p-10 text-center text-muted font-semibold">
                    {t.admin.noUsersFound}
                  </div>
                )}
              </div>

              {/* Pagination */}
              <div className="relative z-10 px-5 py-4 border-t border-line bg-subtle flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-muted">
                    {t.admin.showing}
                  </span>

                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded-xl bg-surface border border-line px-2 py-1 text-sm font-medium text-ink"
                  >
                    {[10, 20, 30, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-sm font-medium text-muted">
                  {t.common.page} {page} / {totalPages}, {totalCount} {t.admin.users2}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => fetchUsers(page - 1)}
                    disabled={page <= 1 || loading}
                    className="px-3 py-2 rounded-xl border border-line text-muted disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  <button
                    onClick={() => fetchUsers(page + 1)}
                    disabled={page >= totalPages || loading}
                    className="px-3 py-2 rounded-xl bg-primary text-on-primary disabled:opacity-40"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {selectedUserId && (
            <AdminUserDetailModal
              userId={selectedUserId}
              onClose={() => setSelectedUserId(null)}
            />
          )}
        </div>
      </div>
    </Layout>
  );
}
