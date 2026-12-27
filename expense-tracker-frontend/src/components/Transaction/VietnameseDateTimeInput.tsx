import { useRef } from "react";
import { ChevronDown } from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";

const pad = (value: number) => String(value).padStart(2, "0");

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Một ô ngày giờ. Ô gốc của trình duyệt nằm trong suốt ở trên để vẫn dùng được
 * bảng chọn và bàn phím; chữ hiển thị tự viết vì ô gốc theo ngôn ngữ của máy
 * (tiếng Anh sẽ ra tháng/ngày).
 */
export default function VietnameseDateTimeInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, language } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  const [dateKey, time = ""] = value.split("T");
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const day = new Date(`${dateKey}T00:00:00`).toLocaleDateString(
    language === "vi" ? "vi-VN" : "en-GB",
    { day: "2-digit", month: "2-digit", year: "numeric" },
  );
  const prefix =
    dateKey === toDateKey(new Date())
      ? `${t.dashboard.today}, `
      : dateKey === toDateKey(yesterday)
        ? `${t.record.yesterday}, `
        : "";

  return (
    <div className="field relative flex items-center justify-between gap-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
      <span aria-hidden="true">
        {prefix}
        {day} · {time.slice(0, 5)}
      </span>
      <ChevronDown size={16} className="shrink-0 text-muted" aria-hidden="true" />
      <input
        ref={inputRef}
        id={id}
        type="datetime-local"
        value={value.slice(0, 16)}
        onClick={() => {
          try {
            inputRef.current?.showPicker?.();
          } catch {
            // Trình duyệt chặn thì ô vẫn nhập được bằng bàn phím.
          }
        }}
        onChange={(event) => {
          // Xóa trống thì giữ giá trị cũ, giao dịch luôn phải có ngày.
          if (event.target.value) onChange(event.target.value);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
