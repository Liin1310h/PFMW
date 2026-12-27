import type { ButtonHTMLAttributes, ReactNode } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Tên hành động, dùng cho tooltip và trình đọc màn hình. */
  label: string;
  danger?: boolean;
  children: ReactNode;
}

export default function IconButton({
  label,
  danger = false,
  children,
  className = "",
  ...props
}: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 md:size-9 [&_svg]:size-4 ${
        danger
          ? "text-danger hover:bg-danger-soft"
          : "text-muted hover:bg-subtle hover:text-ink"
      } ${className}`}
    >
      {children}
    </button>
  );
}
