import { useTranslation } from "../../hook/useTranslation";

const dateInputClass = "field min-w-0 px-2.5";

function parseDateParts(value: string) {
  const now = new Date();

  const fallback = {
    year: String(now.getFullYear()),
    month: String(now.getMonth() + 1).padStart(2, "0"),
    day: String(now.getDate()).padStart(2, "0"),
  };

  if (!value) return fallback;

  const [year, month, day] = value.split("-");

  if (!year || !month || !day) {
    return fallback;
  }

  return {
    year,
    month,
    day,
  };
}

function normalizeDateParts(parts: {
  year: string;
  month: string;
  day: string;
}) {
  const year = Number(parts.year);
  const month = Number(parts.month);

  const maxDay = new Date(year, month, 0).getDate();

  const day = Math.min(Number(parts.day), maxDay);

  return {
    year: String(year),
    month: String(month).padStart(2, "0"),
    day: String(day).padStart(2, "0"),
  };
}

export default function VietnameseDateInput({
  value,
  onChange,
  minYear,
  maxYear,
}: {
  value: string;
  onChange: (value: string) => void;
  minYear?: number;
  maxYear?: number;
}) {
  const { t } = useTranslation();
  const parsed = parseDateParts(value);

  const currentYear = new Date().getFullYear();

  const firstYear = minYear ?? currentYear - 2;

  const lastYear = maxYear ?? currentYear + 15;

  const updatePart = (part: "day" | "month" | "year", nextValue: string) => {
    const normalized = normalizeDateParts({
      ...parsed,
      [part]: nextValue,
    });

    onChange(`${normalized.year}-${normalized.month}-${normalized.day}`);
  };

  const daysInMonth = new Date(
    Number(parsed.year),
    Number(parsed.month),
    0,
  ).getDate();

  const dayOptions = Array.from(
    {
      length: daysInMonth,
    },
    (_, index) => String(index + 1).padStart(2, "0"),
  );

  const yearOptions = Array.from(
    {
      length: Math.max(1, lastYear - firstYear + 1),
    },
    (_, index) => String(firstYear + index),
  );

  return (
    <div className="grid grid-cols-3 gap-3">
      <select
        value={parsed.day}
        onChange={(event) => updatePart("day", event.target.value)}
        className={dateInputClass}
        aria-label={t.dashboard.day}
      >
        {dayOptions.map((day) => (
          <option key={day} value={day}>
            {t.dashboard.day} {Number(day)}
          </option>
        ))}
      </select>

      <select
        value={parsed.month}
        onChange={(event) => updatePart("month", event.target.value)}
        className={dateInputClass}
        aria-label={t.common.month}
      >
        {Array.from(
          {
            length: 12,
          },
          (_, index) => {
            const month = String(index + 1).padStart(2, "0");

            return (
              <option key={month} value={month}>
                {t.common.month} {index + 1}
              </option>
            );
          },
        )}
      </select>

      <select
        value={parsed.year}
        onChange={(event) => updatePart("year", event.target.value)}
        className={dateInputClass}
        aria-label={t.common.year}
      >
        {yearOptions.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}
