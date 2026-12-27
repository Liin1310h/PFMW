import { useState } from "react";

import { useTranslation } from "../../hook/useTranslation";
import { formatCompact } from "../../theme/chartTheme";
import { formatMoney } from "../../utils/formatMoney";

export type ForecastChartDay = {
  date: string;
  total: number;
  /** Phần của `total` đã biết chắc: khoản định kỳ và kỳ trả nợ. */
  planned: number;
  lower: number;
  upper: number;
};

interface Props {
  days: ForecastChartDay[];
  currency: string;
}

const parseDay = (value: string) => new Date(`${value}T00:00:00`);

const weekday = (value: string, language: string) => {
  const day = parseDay(value);
  if (language !== "vi") {
    return day.toLocaleDateString("en-GB", { weekday: "short" });
  }
  return day.getDay() === 0 ? "CN" : `T${day.getDay() + 1}`;
};

const fullDay = (value: string, language: string) =>
  parseDay(value).toLocaleDateString(language === "vi" ? "vi-VN" : "en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
  });

/** Số rút gọn: bỏ số lẻ của hàng nghìn ("158,7 k" → "159 k") để vừa cột hẹp. */
const barLabel = (value: number, language: string) =>
  formatCompact(
    value >= 10_000 && value < 1_000_000
      ? Math.round(value / 1_000) * 1_000
      : value,
    language,
  );

/** Dự báo theo ngày: mỗi ngày một cột, số tiền ghi ngay trên đầu cột. */
export default function ForecastChart({ days, currency }: Props) {
  const { t, language } = useTranslation();
  const [selected, setSelected] = useState(0);

  const max = Math.max(...days.map((day) => day.total), 0);
  const active = days[Math.min(selected, days.length - 1)];

  if (!active) return null;

  const plannedOf = (day: ForecastChartDay) => Math.min(day.planned, day.total);
  const activePlanned = plannedOf(active);
  const hasPlanned = days.some((day) => day.planned > 0);

  return (
    <div>
      {hasPlanned && (
        <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <Legend color="bg-primary" label={t.dashboard.legendPlanned} />
          <Legend color="bg-primary/55" label={t.dashboard.legendForecast} />
        </ul>
      )}

      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          const isActive = day === active;
          const planned = plannedOf(day);
          const forecast = day.total - planned;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelected(index)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setSelected(index);
              }}
              aria-pressed={isActive}
              aria-label={`${fullDay(day.date, language)}: ${formatMoney(day.total, currency)}${
                planned > 0
                  ? `, ${t.dashboard.legendPlanned} ${formatMoney(planned, currency)}`
                  : ""
              }`}
              className={`min-w-0 rounded-lg pb-1.5 pt-2 text-center transition-colors ${
                isActive ? "bg-primary-soft" : ""
              }`}
            >
              <span className="flex h-48 flex-col items-center justify-end border-b border-line">
                <span
                  className={`mb-1 whitespace-nowrap text-xs tabular-nums sm:text-sm ${
                    isActive ? "font-semibold text-ink" : "text-muted"
                  }`}
                >
                  {barLabel(day.total, language)}
                </span>
                {day.total > 0 && (
                  // 10rem là chiều cao tối đa của cột, phần còn lại dành cho nhãn
                  <span
                    className="flex w-6 flex-col gap-0.5 overflow-hidden rounded-t sm:w-9"
                    style={{ height: `max(4px, ${(day.total / max) * 10}rem)` }}
                  >
                    {forecast > 0 && (
                      <span
                        className="min-h-px basis-0 bg-primary/55"
                        style={{ flexGrow: forecast }}
                      />
                    )}
                    {planned > 0 && (
                      <span
                        className="min-h-px basis-0 bg-primary"
                        style={{ flexGrow: planned }}
                      />
                    )}
                  </span>
                )}
              </span>

              <span
                className={`mt-1.5 block text-sm ${
                  isActive ? "font-semibold text-primary" : "text-ink"
                }`}
              >
                {weekday(day.date, language)}
              </span>
              <span className="block text-xs tabular-nums text-muted">
                {parseDay(day.date).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "2-digit",
                })}
              </span>
            </button>
          );
        })}
      </div>

      <dl className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between gap-4 font-semibold">
          <dt className="first-letter:uppercase">
            {fullDay(active.date, language)}
          </dt>
          <dd>{formatMoney(active.total, currency)}</dd>
        </div>
        {/* Luôn giữ dòng này khi tuần có khoản phải trả, để khung không nhảy */}
        {hasPlanned && (
          <div className="flex justify-between gap-4 text-muted">
            <dt>{t.dashboard.legendPlanned}</dt>
            <dd>{formatMoney(activePlanned, currency)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4 text-muted">
          <dt>{t.dashboard.possibleRange}</dt>
          <dd className="text-right">
            {barLabel(active.lower, language)} {t.dashboard.to}{" "}
            {barLabel(active.upper, language)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <span className={`size-3 rounded-sm ${color}`} />
      {label}
    </li>
  );
}
