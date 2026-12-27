import {
  FolderTree,
  HandCoins,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  PieChart,
  Plus,
  Repeat2,
  Shield,
  Tags,
  Users,
  Wallet,
} from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";

import { useTranslation } from "../../hook/useTranslation";
import Logo from "../Base/Logo";

interface Props {
  mode?: "user" | "admin";
  onNavigate?: () => void;
}

export default function Sidebar({ mode = "user", onNavigate }: Props) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const logout = () => {
    localStorage.removeItem("token");
    navigate("/");
  };

  const groups =
    mode === "admin"
      ? [
          [
            { to: "/admin/dashboard", icon: Shield, label: t.nav.adminDashboard },
            { to: "/admin/users", icon: Users, label: t.nav.adminUserManagement },
            {
              to: "/admin/categories",
              icon: Tags,
              label: t.nav.adminCategoryManagement,
            },
          ],
        ]
      : [
          [
            { to: "/dashboard", icon: LayoutDashboard, label: t.nav.dashboard },
            { to: "/history", icon: History, label: t.nav.history },
            { to: "/analytics", icon: PieChart, label: t.nav.analytics },
          ],
          [
            { to: "/budget", icon: Wallet, label: t.nav.budget },
            {
              to: "/recurring-transactions",
              icon: Repeat2,
              label: t.nav.recurringTransaction,
            },
            { to: "/loan", icon: HandCoins, label: t.nav.loan },
          ],
          [
            { to: "/accountManager", icon: Landmark, label: t.nav.accountManager },
            {
              to: "/categoryManager",
              icon: FolderTree,
              label: t.nav.categoryManager,
            },
          ],
        ];

  return (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-14 shrink-0 items-center gap-2.5 px-4 text-lg font-semibold">
        <Logo size={28} />
        {mode === "admin" ? "Expensy Admin" : "Expensy"}
      </div>

      {mode === "user" && (
        <div className="px-3 pt-2">
          <NavLink
            to="/addExpense"
            onClick={onNavigate}
            className="btn-primary w-full"
          >
            <Plus size={18} />
            {t.nav.addExpense}
          </NavLink>
        </div>
      )}

      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {groups.map((items, index) => (
          <ul
            key={index}
            className={`space-y-0.5 ${index > 0 ? "mt-3 border-t border-line pt-3" : ""}`}
          >
            {items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors lg:min-h-10 ${
                      isActive
                        ? "bg-primary-soft font-medium text-primary"
                        : "text-ink hover:bg-subtle"
                    }`
                  }
                >
                  <item.icon size={18} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        ))}
      </nav>

      <div className="shrink-0 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={logout}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted transition-colors hover:bg-subtle hover:text-ink lg:min-h-10"
        >
          <LogOut size={18} />
          {t.nav.logout}
        </button>
      </div>
    </div>
  );
}
