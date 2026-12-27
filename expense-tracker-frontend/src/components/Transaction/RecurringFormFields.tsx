import type { ReactNode } from "react";

export function FieldLabel({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-sm font-medium text-muted">
      {icon}
      {label}
    </label>
  );
}

export function ToggleRow({
  title,
  description,
  checked,
  onChange,
  disabled,
  icon,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
  icon: ReactNode;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-muted">
          {icon}
        </span>

        <div>
          <p className="text-sm font-semibold text-ink">
            {title}
          </p>

          <p className="mt-1 text-sm font-medium text-muted">
            {description}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? "bg-primary" : "bg-subtle"
        }`}
        aria-pressed={checked}
        disabled={disabled}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-surface  transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}
