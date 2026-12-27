import { translateServerText } from "../../utils/serverText";
import { Bell, Menu, Moon, Settings2, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { CURRENCIES } from "../../constants/currencies";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { useSettings } from "../../context/SettingsContext";
import { useTranslation } from "../../hook/useTranslation";
import type { NotificationItem } from "../../services/notification/notificationService";
import { formatDayTime } from "../../utils/formatDate";

type Panel = "notifications" | "settings" | null;

const iconButton =
  "relative flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-ink";

const popover =
  "absolute right-0 top-full z-50 mt-1 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface shadow-overlay";

export default function Topbar({
  mode = "user",
  onOpenMenu,
}: {
  mode?: "user" | "admin";
  onOpenMenu: () => void;
}) {
  const { user } = useAuth();
  const { language, theme, currency, setLanguage, setTheme, setCurrency } =
    useSettings();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const {
    notifications,
    unreadCount,
    loadingNotifications,
    loadNotifications,
    markOneAsRead,
    markAllAsRead,
  } = useNotifications();

  const [panel, setPanel] = useState<Panel>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const titles: Record<string, string> = {
    "/dashboard": t.nav.dashboard,
    "/addExpense": t.nav.addExpense,
    "/accountManager": t.nav.accountManager,
    "/categoryManager": t.nav.categoryManager,
    "/budget": t.nav.budget,
    "/loan": t.nav.loan,
    "/history": t.nav.history,
    "/analytics": t.nav.analytics,
    "/recurring-transactions": t.nav.recurringTransaction,
    "/admin/dashboard": t.nav.adminDashboard,
    "/admin/users": t.nav.adminUserManagement,
    "/admin/categories": t.nav.adminCategoryManagement,
  };

  useEffect(() => {
    if (!panel) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) setPanel(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel(null);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [panel]);

  const toggleNotifications = () => {
    if (panel !== "notifications") void loadNotifications();
    setPanel(panel === "notifications" ? null : "notifications");
  };

  const openNotification = async (item: NotificationItem) => {
    try {
      await markOneAsRead(item);
      setPanel(null);
      if (item.redirectUrl) navigate(item.redirectUrl);
    } catch (error) {
      console.error("Read notification error:", error);
    }
  };

  const readAll = async () => {
    try {
      await markAllAsRead();
    } catch (error) {
      console.error("Mark all notifications error:", error);
    }
  };

  const segment = (active: boolean) =>
    `min-h-10 flex-1 rounded-md text-sm transition-colors ${
      active ? "bg-surface font-medium text-ink" : "text-muted hover:text-ink"
    }`;

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface pl-4 pr-2 lg:px-6">
      <h1 className="truncate text-lg font-semibold">
        {titles[pathname] ?? t.nav.dashboard}
      </h1>

      <div ref={panelRef} className="relative flex items-center">
        <button
          type="button"
          onClick={toggleNotifications}
          aria-expanded={panel === "notifications"}
          aria-label={`${t.topbar.notifications}: ${unreadCount} ${t.topbar.unread}`}
          className={iconButton}
        >
          <Bell size={20} />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 min-w-5 rounded-full bg-danger px-1 text-center text-xs font-medium leading-5 text-surface">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setPanel(panel === "settings" ? null : "settings")}
          aria-expanded={panel === "settings"}
          aria-label={t.topbar.settings}
          className={iconButton}
        >
          <Settings2 size={20} />
        </button>

        {mode === "admin" && (
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label={t.nav.openSidebar}
            className={`${iconButton} lg:hidden`}
          >
            <Menu size={20} />
          </button>
        )}

        {panel === "notifications" && (
          <div className={popover}>
            <div className="flex min-h-12 items-center justify-between border-b border-line px-4">
              <h2 className="font-semibold">{t.topbar.notifications}</h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={readAll}
                  className="min-h-11 text-sm text-primary hover:underline"
                >
                  {t.topbar.readAll}
                </button>
              )}
            </div>

            <div className="max-h-96 divide-y divide-line overflow-y-auto">
              {loadingNotifications || notifications.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted">
                  {loadingNotifications
                    ? t.common.loading
                    : t.topbar.noNotifications}
                </p>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openNotification(item)}
                    className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle"
                  >
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        item.isRead ? "bg-line" : "bg-primary"
                      }`}
                    />
                    <span className="min-w-0 text-sm">
                      <span
                        className={`block ${item.isRead ? "" : "font-semibold"}`}
                      >
                        {translateServerText(item.title)}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-muted">
                        {translateServerText(item.message)}
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {formatDayTime(item.createdAt)}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {panel === "settings" && (
          <div className={`${popover} space-y-4 p-4`}>
            {user?.name && <p className="font-semibold">{user.name}</p>}

            <label className="block text-sm text-muted">
              {t.common.currency}
              <select
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                className="field mt-1"
              >
                {CURRENCIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} ({item.symbol}) {item.label}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <p className="mb-1 text-sm text-muted">{t.topbar.language}</p>
              <div className="flex rounded-lg bg-subtle p-1">
                <button
                  type="button"
                  aria-pressed={language === "vi"}
                  onClick={() => setLanguage("vi")}
                  className={segment(language === "vi")}
                >
                  Tiếng Việt
                </button>
                <button
                  type="button"
                  aria-pressed={language === "en"}
                  onClick={() => setLanguage("en")}
                  className={segment(language === "en")}
                >
                  English
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1 text-sm text-muted">{t.topbar.theme}</p>
              <div className="flex rounded-lg bg-subtle p-1">
                <button
                  type="button"
                  aria-pressed={theme !== "dark"}
                  onClick={() => setTheme("light")}
                  className={`${segment(theme !== "dark")} inline-flex items-center justify-center gap-2`}
                >
                  <Sun size={16} /> {t.topbar.light}
                </button>
                <button
                  type="button"
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                  className={`${segment(theme === "dark")} inline-flex items-center justify-center gap-2`}
                >
                  <Moon size={16} /> {t.topbar.dark}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
