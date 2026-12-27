import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";

import IconButton from "./IconButton";

export type ActionItem = {
  label: string;
  icon: ReactNode;
  danger?: boolean;
  onSelect: () => void;
};

interface Props {
  /** Tên nút mở, nên kèm tên đối tượng: "Thao tác với Ăn uống". */
  label: string;
  items: ActionItem[];
}

/** Nút "⋯" mở danh sách thao tác có chữ. Mũi tên để di chuyển, Escape để đóng. */
export default function ActionMenu({ label, items }: Props) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const focusTrigger = () => rootRef.current?.querySelector("button")?.focus();

  useEffect(() => {
    if (!open) return;

    menuRef.current?.querySelector("button")?.focus();
    // Mục cuối trang: kéo menu vào vùng nhìn thấy.
    menuRef.current?.scrollIntoView({ block: "nearest" });

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
      focusTrigger();
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }

    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;

    event.preventDefault();
    const buttons = Array.from(menuRef.current?.querySelectorAll("button") ?? []);
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(current + step + buttons.length) % buttons.length]?.focus();
  };

  if (items.length === 0) return null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <IconButton
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal />
      </IconButton>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-line bg-surface p-1 shadow-overlay"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                // Hộp thoại mở ra sau sẽ trả focus về nút này khi đóng.
                focusTrigger();
                item.onSelect();
              }}
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0 ${
                item.danger
                  ? "text-danger hover:bg-danger-soft"
                  : "hover:bg-subtle"
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
