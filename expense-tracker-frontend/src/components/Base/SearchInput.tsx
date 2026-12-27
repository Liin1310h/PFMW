import { Search, X } from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";

interface Props {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}

export default function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}: Props) {
  const { t } = useTranslation();

  return (
    <div
      className={`flex items-center gap-3 px-4 py-2.5 rounded-lg
      bg-surface 
      border border-line 
      
      focus-within:border-primary/40
      focus-within:ring-2 focus-within:ring-primary/30
      focus-within:bg-surface 
      transition-all duration-200 ${className}`}
    >
      <Search
        size={16}
        className="text-muted shrink-0"
        strokeWidth={2.5}
      />

      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="bg-transparent outline-none text-sm w-full min-w-0 border-none font-medium text-ink placeholder:text-muted"
      />

      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t.common.clearSearch}
          className="-my-2.5 -mr-3 h-11 w-11 shrink-0 rounded-xl flex items-center justify-center text-muted hover:bg-subtle hover:text-ink transition-all"
        >
          <X size={14} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}
