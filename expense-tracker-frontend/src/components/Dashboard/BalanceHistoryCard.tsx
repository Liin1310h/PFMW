import { useTranslation } from "../../hook/useTranslation";
import { Line } from "react-chartjs-2";

import {
  chartFont,
  formatCompact,
  tooltipStyle,
  useChartTheme,
} from "../../theme/chartTheme";
import { formatMoney } from "../../utils/formatMoney";
import SegmentedControl from "../Base/SegmentedControl";
import { rangeOptions, type ChartRange } from "./dashboardHelpers";

/** "2026-12-21" thành "21/12"; nhãn dạng khác giữ nguyên. */
const shortDay = (label: string) =>
  label.replace(/^\d{4}-(\d{2})-(\d{2})$/, "$2/$1");

interface Props {
  loading: boolean;
  chart: { labels: string[]; balances: number[] } | null;
  currency: string;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  getRangeLabel: (range: ChartRange) => string;
}

export default function BalanceHistoryCard({
  loading,
  chart,
  currency,
  range,
  onRangeChange,
  getRangeLabel,
}: Props) {
  const { t, language } = useTranslation();
  const theme = useChartTheme();
  const ticks = { color: theme.muted, font: chartFont };

  return (
    <section className="panel p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t.dashboard.balanceHistory}</h2>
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

      <div className="h-64">
        {loading && !chart ? (
          <div className="h-full animate-pulse rounded-lg bg-subtle" />
        ) : chart?.labels?.length ? (
          <Line
            key={range}
            data={{
              labels: chart.labels.map(shortDay),
              datasets: [
                {
                  label: t.dashboard.balanceLabel,
                  data: chart.balances,
                  borderColor: theme.primary,
                  backgroundColor: theme.primaryFill,
                  fill: true,
                  tension: 0,
                  pointRadius: 0,
                  pointHoverRadius: 5,
                  borderWidth: 2,
                },
              ],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { display: false },
                tooltip: {
                  ...tooltipStyle(theme),
                  displayColors: false,
                  callbacks: {
                    label: (context) =>
                      formatMoney(Number(context.parsed.y || 0), currency),
                  },
                },
              },
              interaction: { mode: "index", intersect: false },
              scales: {
                x: {
                  grid: { display: false },
                  border: { color: theme.line },
                  ticks: { ...ticks, maxRotation: 0, autoSkipPadding: 16 },
                },
                y: {
                  grid: { color: theme.line },
                  border: { display: false },
                  ticks: {
                    ...ticks,
                    maxTicksLimit: 5,
                    callback: (value) => formatCompact(Number(value), language),
                  },
                },
              },
            }}
          />
        ) : (
          <p className="text-sm text-muted">
            {t.dashboard.balanceEmpty}
          </p>
        )}
      </div>
    </section>
  );
}
