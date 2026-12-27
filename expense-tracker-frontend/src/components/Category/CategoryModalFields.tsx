import type { ReactNode } from "react";

export function FieldContainer({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-xl border border-line bg-surface p-4"
    >
      {children}
    </div>
  );
}

export function FieldLabel({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-sm font-medium text-muted">
      {icon}
      {text}
    </label>
  );
}
