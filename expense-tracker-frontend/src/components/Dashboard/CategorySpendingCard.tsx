import { useTranslation } from "../../hook/useTranslation";
import { useMemo } from "react";

import { formatMoney } from "../../utils/formatMoney";
import SegmentedControl from "../Base/SegmentedControl";
import { rangeOptions, type ChartRange } from "./dashboardHelpers";

interface Props {
  loading: boolean;
  chart: { labels: string[]; values: number[] } | null;
  currency: string;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  getRangeLabel: (range: ChartRange) => string;
}

export default function CategorySpendingCard({
  loading,
  chart,
  currency,
  range,
  onRangeChange,
  getRangeLabel,
}: Props) {
  const { t } = useTranslation();
  const categories = useMemo(() => {
    const values = (chart?.values ?? []).map((value) => Number(value || 0));
    const total = values.reduce((sum, value) => sum + value, 0);

    return (chart?.labels ?? [])
      .map((label, index) => ({
        label,
        value: values[index] ?? 0,
        percent: total > 0 ? (values[index] / total) * 100 : 0,
      }))
      .sort((first, second) => second.value - first.value)
      .slice(0, 6);
  }, [chart]);

  return (
    <section className="panel p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t.dashboard.byCategory}</h2>
        <SegmentedControl
          label={t.dashboard.rangeLabel}
          value={range}
          options={rangeOptions.map((value) => ({
            value,
            label: getRangeLabel(value),
          }))}
          onChange={onRangeChange}
        />
      </div>

      {loading && !chart ? (
        <div className="h-48 animate-pulse rounded-lg bg-subtle" />
      ) : categories.length === 0 ? (
        <p className="text-sm text-muted">
          {t.dashboard.byCategoryEmpty}
        </p>
      ) : (
        <ul className="space-y-3.5">
          {categories.map((item) => (
            <li key={item.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{item.label}</span>
                <span className="shrink-0 font-medium">
                  {formatMoney(item.value, currency)}{" "}
                  <span className="font-normal text-muted">
                    {Math.round(item.percent)}%
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-2 bg-subtle">
                <div
                  className="h-full bg-primary/70"
                  style={{ width: `${item.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
