import { useTranslation } from "../hook/useTranslation";
import { useState } from "react";

import ModalPortal from "../components/Base/ModalPortal";
import BottomNav from "../components/Layout/BottomNav";
import Sidebar from "../components/Layout/Sidebar";
import Topbar from "../components/Layout/Topbar";

export default function Layout({
  children,
  mode = "user",
}: {
  children: React.ReactNode;
  mode?: "user" | "admin";
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="flex h-dvh overflow-hidden bg-paper text-ink">
      <aside className="hidden w-60 shrink-0 border-r border-line lg:block">
        <Sidebar mode={mode} />
      </aside>

      {menuOpen && (
        <ModalPortal label="Menu" onClose={closeMenu} className="z-50 lg:hidden">
          <button
            type="button"
            aria-label={t.common.closeMenu}
            className="absolute inset-0 bg-scrim"
            onClick={closeMenu}
          />
          <aside className="absolute inset-y-0 right-0 w-72 max-w-[85vw] shadow-overlay">
            <Sidebar mode={mode} onNavigate={closeMenu} />
          </aside>
        </ModalPortal>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar mode={mode} onOpenMenu={() => setMenuOpen(true)} />

        <main className="min-h-0 flex-1">
          <div
            id="layout-main"
            className="relative mx-auto h-full max-w-7xl overflow-hidden px-4 pt-4 lg:px-6 lg:pt-6"
          >
            {children}
          </div>
        </main>

        {mode === "user" && <BottomNav onOpenMenu={() => setMenuOpen(true)} />}
      </div>
    </div>
  );
}
