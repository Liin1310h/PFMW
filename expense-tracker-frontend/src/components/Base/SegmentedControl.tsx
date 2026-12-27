interface Props<T extends string | number> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Chọn một trong vài lựa chọn ngắn. */
export default function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className = "",
}: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex rounded-lg bg-subtle p-1 ${className}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-9 flex-1 whitespace-nowrap rounded-md px-3 text-sm transition-colors ${
            option.value === value
              ? "bg-surface font-medium text-ink"
              : "text-muted hover:text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
