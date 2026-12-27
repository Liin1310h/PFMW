import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Line } from "react-chartjs-2";

import { useTranslation } from "../../hook/useTranslation";
import { replaceVar } from "../../locales";
import {
  getBalanceForecast,
  type BalanceForecast,
} from "../../services/forecastService";
import {
  chartFont,
  formatCompact,
  tooltipStyle,
  useChartTheme,
} from "../../theme/chartTheme";
import { formatMoney } from "../../utils/formatMoney";
import PurchaseScenarioPanel from "./PurchaseScenarioPanel";

/** "2026-12-21" thành "21/12". */
const shortDay = (value: string) =>
  value.replace(/^\d{4}-(\d{2})-(\d{2})$/, "$2/$1");

const percent = (value: number) => Math.round(value * 100);

interface Props {
  currency: string;
  /** Đổi giá trị này để tải lại, ví dụ sau khi vừa ghi giao dịch. */
  reloadKey: number;
}

/**
 * Số dư dự kiến 30 ngày tới dưới dạng khoảng, kèm khả năng bị âm tiền.
 * Khoảng tô màu là khoảng 80%, đường ở giữa là mức giữa.
 */
export default function BalanceForecastCard({ currency, reloadKey }: Props) {
  const { t, language } = useTranslation();
  const theme = useChartTheme();
  const [forecast, setForecast] = useState<BalanceForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);

  const fetchForecast = useCallback(
    () =>
      getBalanceForecast(currency)
        .then((result) => {
          setForecast(result);
          setFailed(false);
        })
        .catch((error) => {
          console.error("Balance forecast load error:", error);
          setForecast(null);
          setFailed(true);
        })
        .finally(() => setLoading(false)),
    [currency],
  );

  // Tải khi đổi tiền tệ hoặc khi trang vừa ghi giao dịch (reloadKey đổi).
  useEffect(() => {
    void fetchForecast();
  }, [fetchForecast, reloadKey]);

  const load = () => {
    setLoading(true);
    void fetchForecast();
  };

  const money = (value: number) =>
    formatMoney(value, forecast?.currency ?? currency, language);
  const range = percent(forecast?.confidence ?? 0.8);
  const ticks = { color: theme.muted, font: chartFont };
  const target = forecast?.target;
  const estimatedIncomes =
    forecast?.scheduledFlows.filter((flow) => flow.isEstimated) ?? [];
  const warnings = new Set(forecast?.warnings ?? []);

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="pt-2 text-lg font-semibold">
          {replaceVar(t.balanceForecast.title, {
            days: forecast?.horizonDays ?? 30,
          })}
        </h2>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          aria-label={t.dashboard.recalculate}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-ink disabled:opacity-55"
        >
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {loading && !forecast ? (
        <div role="status" aria-label={t.dashboard.forecasting}>
          <div className="h-6 w-64 animate-pulse rounded-lg bg-subtle" />
          <div className="mt-4 h-56 animate-pulse rounded-lg bg-subtle" />
        </div>
      ) : failed || !forecast ? (
        <div className="py-6">
          <p className="text-sm text-muted">{t.balanceForecast.failed}</p>
          <button
            type="button"
            onClick={load}
            className="btn-secondary mt-4"
          >
            {t.dashboard.retry}
          </button>
        </div>
      ) : !forecast.hasAccounts || !target ? (
        <p className="py-4 text-sm text-muted">
          {t.balanceForecast.needAccount}
        </p>
      ) : (
        <>
          <p
            className={`mb-4 mt-1 max-w-prose ${
              target.lower < 0 ? "font-medium text-danger" : ""
            }`}
          >
            {replaceVar(t.balanceForecast.range, {
              percent: range,
              lower: money(target.lower),
              upper: money(target.upper),
              date: shortDay(target.date),
            })}
          </p>

          <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <li className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-3 rounded-sm"
                style={{ backgroundColor: theme.primaryFill }}
              />
              {replaceVar(t.balanceForecast.legendRange, { percent: range })}
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-0.5 w-4 rounded"
                style={{ backgroundColor: theme.primary }}
              />
              {t.balanceForecast.legendMedian}
            </li>
          </ul>

          <div className="h-56">
            <Line
              data={{
                labels: forecast.points.map((point) => shortDay(point.date)),
                datasets: [
                  {
                    label: t.balanceForecast.legendRange,
                    data: forecast.points.map((point) => point.upper),
                    borderColor: "transparent",
                    backgroundColor: theme.primaryFill,
                    fill: "+1",
                    pointRadius: 0,
                    pointHoverRadius: 0,
                  },
                  {
                    label: t.balanceForecast.legendRange,
                    data: forecast.points.map((point) => point.lower),
                    borderColor: "transparent",
                    fill: false,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                  },
                  {
                    label: t.balanceForecast.legendMedian,
                    data: forecast.points.map((point) => point.median),
                    borderColor: theme.primary,
                    borderWidth: 2,
                    fill: false,
                    tension: 0,
                    pointRadius: 0,
                    pointHoverRadius: 4,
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
                    // Chỉ một dòng cho mỗi ngày: mức giữa và khoảng.
                    filter: (item) => item.datasetIndex === 2,
                    callbacks: {
                      label: (context) => {
                        const point = forecast.points[context.dataIndex];
                        return [
                          `${t.balanceForecast.legendMedian}: ${money(point.median)}`,
                          `${replaceVar(t.balanceForecast.legendRange, {
                            percent: range,
                          })}: ${money(point.lower)} – ${money(point.upper)}`,
                        ];
                      },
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
                      callback: (value) =>
                        formatCompact(Number(value), language),
                    },
                  },
                },
              }}
            />
          </div>

          <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">{t.dashboard.currentBalance}</dt>
              <dd className="font-medium">{money(forecast.currentBalance)}</dd>
            </div>
            {forecast.lowestBalance && (
              <div className="flex justify-between gap-4">
                <dt className="text-muted">{t.balanceForecast.lowest}</dt>
                <dd
                  className={`font-medium ${
                    forecast.lowestBalance.median < 0 ? "text-danger" : ""
                  }`}
                >
                  {money(forecast.lowestBalance.median)}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <dt className="text-muted">{t.balanceForecast.chanceNegative}</dt>
              <dd
                className={`font-medium ${
                  forecast.probabilityEverNegative >= 0.2 ? "text-danger" : ""
                }`}
              >
                {percent(forecast.probabilityEverNegative)}%
              </dd>
            </div>
          </dl>

          <ul className="mt-3 space-y-1 text-sm text-muted">
            {estimatedIncomes.map((flow) => (
              <li key={`${flow.date}-${flow.name}`}>
                {replaceVar(t.balanceForecast.estimatedIncome, {
                  name: flow.name || t.dashboard.income,
                  amount: money(flow.amount),
                  date: shortDay(flow.date),
                })}
              </li>
            ))}
            {warnings.has("NO_SCHEDULED_INCOME") && (
              <li>{t.balanceForecast.noIncome}</li>
            )}
            {warnings.has("COLD_START") ? (
              <li>{t.balanceForecast.coldStart}</li>
            ) : warnings.has("SHORT_HISTORY") ? (
              <li>{t.balanceForecast.shortHistory}</li>
            ) : (
              <li>{t.balanceForecast.missingRecords}</li>
            )}
          </ul>

          {scenarioOpen ? (
            <PurchaseScenarioPanel
              currency={forecast.currency}
              onClose={() => setScenarioOpen(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setScenarioOpen(true)}
              className="btn-secondary mt-4"
            >
              {t.balanceForecast.scenarioOpen}
            </button>
          )}
        </>
      )}
    </section>
  );
}
