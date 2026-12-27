import { useTranslation } from "../../hook/useTranslation";
import {
  ForecastRiskLevel,
  SpendingPriority,
  type ForecastOverview,
  type ForecastRecommendation,
} from "../../services/forecastService";
import { formatMoney } from "../../utils/formatMoney";
import { translateServerText } from "../../utils/serverText";

interface Props {
  loading: boolean;
  forecast: ForecastOverview | null;
  recommendations: ForecastRecommendation[];
  currency: string;
}

export default function RecommendationsCard({
  loading,
  forecast,
  recommendations,
  currency,
}: Props) {
  const { t } = useTranslation();

  // Dự báo bằng 0 là chưa có dữ liệu, không phải là an toàn.
  const hasForecast = Boolean(
    forecast?.dailyForecasts.some((day) => day.totalAmount > 0),
  );

  const priorityLabels: Record<SpendingPriority, string> = {
    [SpendingPriority.Discretionary]: t.dashboard.prioDiscretionary,
    [SpendingPriority.Flexible]: t.dashboard.prioFlexible,
    [SpendingPriority.Essential]: t.dashboard.prioEssential,
    [SpendingPriority.Mandatory]: t.dashboard.prioMandatory,
  };
  return (
    <section className="panel p-4 sm:p-5">
      <h2 className="text-lg font-semibold">{t.dashboard.cutTitle}</h2>

      {loading && !forecast ? (
        <div className="mt-3 h-24 animate-pulse rounded-lg bg-subtle" />
      ) : recommendations.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          {!forecast || (forecast.balance.hasAccounts && !hasForecast)
            ? t.dashboard.cutWait
            : !forecast.balance.hasAccounts
              ? t.dashboard.cutNeedAccount
              : forecast.riskLevel === ForecastRiskLevel.Safe
                ? t.dashboard.cutNone
                : t.dashboard.cutUnclear}
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            {t.dashboard.cutBy}{" "}
            <span className="font-medium text-ink">
              {formatMoney(forecast?.recommendedReductionAmount ?? 0, currency)}
            </span>{" "}
            {t.dashboard.cutToStay}
          </p>

          <ul className="mt-3 divide-y divide-line">
            {recommendations.map((item) => (
              <li key={item.categoryId} className="py-3 last:pb-0">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0 font-medium">
                    {item.categoryName}{" "}
                    <span className="text-sm font-normal text-muted">
                      {priorityLabels[item.spendingPriority]}
                    </span>
                  </p>
                  <p className="shrink-0 font-semibold">
                    −{formatMoney(item.recommendedReductionAmount, currency)}{" "}
                    <span className="text-sm font-normal text-muted">
                      ({item.recommendedReductionPercent}%)
                    </span>
                  </p>
                </div>
                <p className="mt-0.5 max-w-prose text-sm text-muted">
                  {translateServerText(item.reason)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
