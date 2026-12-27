import { History, LayoutDashboard, Menu, Plus, Wallet } from "lucide-react";
import { NavLink } from "react-router-dom";

import { useTranslation } from "../../hook/useTranslation";

const itemClass =
  "flex min-h-14 flex-col items-center justify-center gap-1 text-xs transition-colors";

/** Thanh điều hướng dưới, chỉ hiện trên điện thoại và máy tính bảng dọc. */
export default function BottomNav({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { t } = useTranslation();

  const link = (to: string, Icon: typeof History, label: string) => (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `${itemClass} ${isActive ? "font-semibold text-primary" : "text-muted"}`
      }
    >
      <Icon size={20} />
      {label}
    </NavLink>
  );

  return (
    <nav
      aria-label={t.nav.main}
      className="grid shrink-0 grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {link("/dashboard", LayoutDashboard, t.nav.dashboard)}
      {link("/history", History, t.nav.historyShort)}
      <NavLink
        to="/addExpense"
        className="m-1.5 flex flex-col items-center justify-center rounded-lg bg-primary text-sm font-medium text-on-primary active:bg-primary-strong"
      >
        <Plus size={20} />
        {t.nav.record}
      </NavLink>
      {link("/budget", Wallet, t.nav.budget)}
      <button
        type="button"
        onClick={onOpenMenu}
        className={`${itemClass} text-muted`}
      >
        <Menu size={20} />
        {t.nav.more}
      </button>
    </nav>
  );
}
