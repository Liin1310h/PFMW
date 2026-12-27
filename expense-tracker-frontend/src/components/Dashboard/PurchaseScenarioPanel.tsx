import { useState, type FormEvent } from "react";
import { Line } from "react-chartjs-2";

import { useTranslation } from "../../hook/useTranslation";
import { replaceVar } from "../../locales";
import {
  getPurchaseScenario,
  type PurchaseScenario,
} from "../../services/forecastService";
import {
  chartFont,
  formatCompact,
  tooltipStyle,
  useChartTheme,
} from "../../theme/chartTheme";
import { formatMoney } from "../../utils/formatMoney";

const MONTH_OPTIONS = [0, 3, 6, 9, 12, 18, 24];

/** "2026-12-21" thành "21/12". */
const shortDay = (value: string) =>
  value.replace(/^\d{4}-(\d{2})-(\d{2})$/, "$2/$1");

const percent = (value: number) => Math.round(value * 100);

const isoDate = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

const tomorrowIso = () => isoDate(new Date(Date.now() + 86_400_000));

/** "15.000.000" hoặc "15,000,000" thành 15000000. VND không có số lẻ. */
const parseAmount = (value: string, currency: string) => {
  const cleaned = value.replace(/[^\d.,]/g, "");
  const normalized =
    currency === "VND"
      ? cleaned.replace(/[.,]/g, "")
      : cleaned.replace(/,/g, "");
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : 0;
};

const parsePercent = (value: string) => {
  const amount = Number(value.replace(",", "."));
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

interface Props {
  currency: string;
  onClose: () => void;
}

/**
 * Thử tình huống: nhập một món định mua (trả thẳng hoặc trả góp) để so
 * số dư thấp nhất và khả năng âm tiền khi có và khi không có món đó.
 */
export default function PurchaseScenarioPanel({ currency, onClose }: Props) {
  const { t, language } = useTranslation();
  const theme = useChartTheme();
  // Chỉ tính một lần khi mở form.
  const [tomorrow] = useState(() => tomorrowIso());

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [downPayment, setDownPayment] = useState("");
  const [months, setMonths] = useState(12);
  const [annualRate, setAnnualRate] = useState("0");
  const [feePercent, setFeePercent] = useState("0");
  const [purchaseDate, setPurchaseDate] = useState(tomorrow);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PurchaseScenario | null>(null);

  const money = (value: number) =>
    formatMoney(value, result?.currency ?? currency, language);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const priceValue = parseAmount(price, currency);
    const downValue = parseAmount(downPayment, currency);

    if (priceValue <= 0) {
      setError(t.balanceForecast.invalidPrice);
      return;
    }
    if (downValue > priceValue) {
      setError(t.balanceForecast.invalidDown);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setResult(
        await getPurchaseScenario({
          currency,
          name: name.trim(),
          price: priceValue,
          downPayment: downValue,
          months,
          annualInterestRate: parsePercent(annualRate),
          feePercent: parsePercent(feePercent),
          purchaseDate,
        }),
      );
    } catch (requestError) {
      console.error("Purchase scenario error:", requestError);
      setResult(null);
      setError(t.balanceForecast.scenarioFailed);
    } finally {
      setLoading(false);
    }
  };

  const baseline = result?.baseline;
  const withPurchase = result?.withPurchase;
  const plan = result?.plan;
  const ticks = { color: theme.muted, font: chartFont };

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">{t.balanceForecast.scenarioTitle}</h3>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-muted hover:text-ink"
        >
          {t.balanceForecast.close}
        </button>
      </div>

      <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2 block">
          <span className="mb-1 block text-muted">
            {t.balanceForecast.itemName}
          </span>
          <input
            className="field"
            value={name}
            maxLength={100}
            placeholder={t.balanceForecast.itemNamePlaceholder}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-muted">
            {t.balanceForecast.price}
          </span>
          <input
            className="field text-right"
            inputMode="decimal"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-muted">
            {t.balanceForecast.downPayment}
          </span>
          <input
            className="field text-right"
            inputMode="decimal"
            value={downPayment}
            placeholder="0"
            onChange={(event) => setDownPayment(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-muted">
            {t.balanceForecast.months}
          </span>
          <select
            className="field"
            value={months}
            onChange={(event) => setMonths(Number(event.target.value))}
          >
            {MONTH_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value === 0
                  ? t.balanceForecast.monthsCash
                  : replaceVar(t.balanceForecast.monthsValue, {
                      months: value,
                    })}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-muted">
            {t.balanceForecast.purchaseDate}
          </span>
          <input
            type="date"
            className="field"
            value={purchaseDate}
            min={tomorrow}
            onChange={(event) => setPurchaseDate(event.target.value)}
          />
        </label>
        {months > 0 && (
          <>
            <label className="block">
              <span className="mb-1 block text-muted">
                {t.balanceForecast.annualRate}
              </span>
              <input
                className="field text-right"
                inputMode="decimal"
                value={annualRate}
                onChange={(event) => setAnnualRate(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-muted">
                {t.balanceForecast.feePercent}
              </span>
              <input
                className="field text-right"
                inputMode="decimal"
                value={feePercent}
                onChange={(event) => setFeePercent(event.target.value)}
              />
            </label>
          </>
        )}
        <div className="col-span-2">
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? t.balanceForecast.calculating : t.balanceForecast.submit}
          </button>
          {error && <p className="mt-2 text-danger">{error}</p>}
        </div>
      </form>

      {result && plan && baseline && withPurchase && (
        <div className="mt-4 space-y-3 text-sm">
          <p>
            {plan.months > 0
              ? replaceVar(t.balanceForecast.monthly, {
                  amount: money(plan.monthlyPayment),
                  months: plan.months,
                })
              : replaceVar(t.balanceForecast.cashPaid, {
                  amount: money(plan.totalPaid),
                  date: shortDay(plan.payments[0]?.date ?? purchaseDate),
                })}{" "}
            {plan.months > 0 &&
              (plan.extraCost > 0
                ? replaceVar(t.balanceForecast.total, {
                    total: money(plan.totalPaid),
                    extra: money(plan.extraCost),
                  })
                : replaceVar(t.balanceForecast.totalSame, {
                    total: money(plan.totalPaid),
                  }))}
          </p>

          <table className="w-full text-left">
            <thead className="text-muted">
              <tr>
                <th className="py-1 font-normal" />
                <th className="py-1 text-right font-normal">
                  {t.balanceForecast.without}
                </th>
                <th className="py-1 text-right font-normal">
                  {t.balanceForecast.with}
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {baseline.lowestBalance && withPurchase.lowestBalance && (
                <tr className="border-t border-line">
                  <td className="py-1.5 text-muted">
                    {t.balanceForecast.lowestCompare}
                  </td>
                  <td className="py-1.5 text-right">
                    {money(baseline.lowestBalance.median)}
                  </td>
                  <td
                    className={`py-1.5 text-right font-medium ${
                      withPurchase.lowestBalance.median < 0 ? "text-danger" : ""
                    }`}
                  >
                    {money(withPurchase.lowestBalance.median)}
                  </td>
                </tr>
              )}
              <tr className="border-t border-line">
                <td className="py-1.5 text-muted">
                  {t.balanceForecast.negativeCompare}
                </td>
                <td className="py-1.5 text-right">
                  {percent(baseline.probabilityEverNegative)}%
                </td>
                <td
                  className={`py-1.5 text-right font-medium ${
                    withPurchase.probabilityEverNegative >= 0.2
                      ? "text-danger"
                      : ""
                  }`}
                >
                  {percent(withPurchase.probabilityEverNegative)}%
                </td>
              </tr>
              {baseline.target && withPurchase.target && (
                <tr className="border-t border-line">
                  <td className="py-1.5 text-muted">
                    {replaceVar(t.balanceForecast.endCompare, {
                      date: shortDay(withPurchase.target.date),
                    })}
                  </td>
                  <td className="py-1.5 text-right">
                    {money(baseline.target.median)}
                  </td>
                  <td className="py-1.5 text-right font-medium">
                    {money(withPurchase.target.median)}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {withPurchase.probabilityEverNegative >= 0.2 && (
            <p className="font-medium text-danger">
              {t.balanceForecast.riskHigh}
            </p>
          )}

          <div className="h-48">
            <Line
              data={{
                labels: withPurchase.points.map((point) =>
                  shortDay(point.date),
                ),
                datasets: [
                  {
                    label: t.balanceForecast.without,
                    data: baseline.points.map((point) => point.median),
                    borderColor: theme.secondary,
                    borderDash: [4, 4],
                    borderWidth: 2,
                    pointRadius: 0,
                    fill: false,
                  },
                  {
                    label: t.balanceForecast.with,
                    data: withPurchase.points.map((point) => point.median),
                    borderColor: theme.primary,
                    borderWidth: 2,
                    pointRadius: 0,
                    fill: false,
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
                    callbacks: {
                      label: (context) =>
                        `${context.dataset.label}: ${money(Number(context.parsed.y || 0))}`,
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
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
            <li className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: theme.secondary }}
              />
              {t.balanceForecast.without}
            </li>
            <li className="flex items-center gap-2">
              <span
                aria-hidden
                className="h-0.5 w-4 rounded"
                style={{ backgroundColor: theme.primary }}
              />
              {t.balanceForecast.with}
            </li>
          </ul>

          {result.paymentsAfterHorizon > 0 && withPurchase.points.length > 0 && (
            <p className="text-muted">
              {replaceVar(t.balanceForecast.afterHorizon, {
                count: result.paymentsAfterHorizon,
                date: shortDay(
                  withPurchase.points[withPurchase.points.length - 1].date,
                ),
                days: result.horizonDays,
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
