import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalPortalProps {
  children: ReactNode;
  /** Gọi khi bấm Escape. Bỏ trống khi đang lưu để không đóng giữa chừng. */
  onClose?: () => void;
  /** Tên hộp thoại, chỉ cần khi bên trong không có tiêu đề h2/h3. */
  label?: string;
  className?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Hộp thoại mở sau nằm cuối; chỉ hộp trên cùng nhận phím.
const openDialogs: HTMLElement[] = [];

/** Lớp phủ toàn màn hình: đóng bằng Escape, giữ focus bên trong, đóng thì trả focus về chỗ cũ. */
export default function ModalPortal({
  children,
  onClose,
  label,
  className = "z-[100]",
}: ModalPortalProps) {
  const headingId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  // Lấy lúc render đầu, trước khi autoFocus bên trong kịp chuyển focus.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    onCloseRef.current = onClose;

    // Nội dung có thể tải xong sau khi mở, nên tìm tiêu đề lại mỗi lần render.
    const root = rootRef.current;
    const heading = label ? null : root?.querySelector("h2, h3");
    if (root && heading) {
      heading.id ||= headingId;
      root.setAttribute("aria-labelledby", heading.id);
    }
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    openDialogs.push(root);
    if (!root.contains(document.activeElement)) root.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== root) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab") return;

      const items = Array.from(
        root.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((item) => item.getClientRects().length > 0);
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;

      if (!first) {
        event.preventDefault();
      } else if (
        event.shiftKey
          ? current === first || current === root
          : current === last
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (!root.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openDialogs.splice(openDialogs.indexOf(root), 1);
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      className={`overlay-root fixed inset-0 outline-none ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
