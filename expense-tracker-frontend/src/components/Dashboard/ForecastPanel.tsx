import { useTranslation } from "../../hook/useTranslation";
import { RefreshCw } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import {
  ForecastRiskLevel,
  type ForecastOverview,
} from "../../services/forecastService";
import { formatMoney } from "../../utils/formatMoney";
import { translateServerText } from "../../utils/serverText";
import { isSurveySkipped } from "../../utils/surveySkip";
import ForecastChart from "./ForecastChart";

interface Props {
  forecast: ForecastOverview | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

export default function ForecastPanel({
  forecast,
  loading,
  error,
  onRefresh,
}: Props) {
  const { t } = useTranslation();
  const days = useMemo(
    () =>
      (forecast?.dailyForecasts ?? []).map((day) => ({
        date: day.date,
        total: Number(day.totalAmount || 0),
        planned: Number(day.knownPlannedAmount || 0),
        lower: Number(day.totalLowerAmount || 0),
        upper: Number(day.totalUpperAmount || 0),
      })),
    [forecast],
  );
  const total = days.reduce((sum, day) => sum + day.total, 0);
  const isCritical = forecast?.riskLevel === ForecastRiskLevel.Critical;

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="pt-2 text-lg font-semibold">{t.dashboard.next7Days}</h2>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label={t.dashboard.recalculate}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-ink disabled:opacity-55"
        >
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {loading && !forecast ? (
        <div role="status" aria-label={t.dashboard.forecasting}>
          <div className="h-9 w-48 animate-pulse rounded-lg bg-subtle" />
          <div className="mt-4 h-64 animate-pulse rounded-lg bg-subtle" />
        </div>
      ) : error || !forecast ? (
        <div className="py-8">
          <p className="font-medium">{t.dashboard.forecastFailed}</p>
          <p className="mt-1 text-sm text-muted">
            {error || t.dashboard.forecastNotReady}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="btn-secondary mt-4"
          >
            {t.dashboard.retry}
          </button>
        </div>
      ) : total === 0 ? (
        <div className="py-4">
          <p className="max-w-prose text-muted">{t.dashboard.forecastEmpty}</p>
          <Link to="/onboarding" className="btn-secondary mt-4">
            {t.dashboard.surveyLink}
          </Link>
        </div>
      ) : (
        <>
          <p className="text-3xl font-semibold tracking-tight">
            {formatMoney(total, forecast.currency)}
          </p>
          <p
            className={`mb-4 mt-1 max-w-prose text-sm ${
              isCritical ? "font-medium text-danger" : "text-muted"
            }`}
          >
            {translateServerText(forecast.riskSummary)}
          </p>

          <ForecastChart days={days} currency={forecast.currency} />

          {isSurveySkipped() && forecast.model.modelUsed === "cold_start" && (
            <Link
              to="/onboarding"
              className="mt-2 inline-flex min-h-11 items-center text-sm text-primary hover:underline"
            >
              {t.dashboard.surveyLink}
            </Link>
          )}

          {forecast.balance.hasAccounts && (
          <dl className="mt-4 space-y-2 border-t border-line pt-3 text-sm">
            <Row
              label={t.dashboard.currentBalance}
              value={formatMoney(
                forecast.balance.currentBalance,
                forecast.currency,
              )}
            />
            <Row
              label={t.dashboard.after7Days}
              value={formatMoney(
                forecast.balance.projectedBalance,
                forecast.currency,
              )}
              danger={forecast.balance.projectedBalance < 0}
            />
            <Row
              label={t.dashboard.worstCase}
              value={formatMoney(
                forecast.balance.projectedWorstCaseBalance,
                forecast.currency,
              )}
              danger={forecast.balance.projectedWorstCaseBalance < 0}
            />
          </dl>
          )}
        </>
      )}
    </section>
  );
}

function Row({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-medium ${danger ? "text-danger" : ""}`}>{value}</dd>
    </div>
  );
}
