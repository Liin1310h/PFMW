import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import {
  getForecastSurvey,
  saveForecastSurvey,
} from "../../services/forecastSurveyService";
import type {
  ForecastSurvey,
  SaveForecastSurveyPayload,
} from "../../types/forecastSurvey";
import { useSettings } from "../../context/SettingsContext";
import { useTranslation } from "../../hook/useTranslation";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { clearSurveySkip, skipSurvey } from "../../utils/surveySkip";
import {
  formatInputByCurrency,
  formatNumberForInput,
  parseInputToNumber,
} from "../../utils/currencyFormatter";
import { CURRENCIES } from "../../constants/currencies";

type OnboardingLocationState = {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
};

const MIN_WEEKEND_MULTIPLIER = 0.1;
const MAX_WEEKEND_MULTIPLIER = 5;
const DEFAULT_WEEKEND_MULTIPLIER = 1;

export default function ForecastSurveyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currency: settingsCurrency } = useSettings();
  const { t, language } = useTranslation();

  const [survey, setSurvey] = useState<ForecastSurvey | null>(null);

  const [selectedCurrency, setSelectedCurrency] = useState(
    settingsCurrency || "VND",
  );

  const [monthlyBudget, setMonthlyBudget] = useState("");

  const [weekendMultiplier, setWeekendMultiplier] = useState(
    DEFAULT_WEEKEND_MULTIPLIER,
  );

  const [activeSpendingDays, setActiveSpendingDays] = useState(7);

  const [loading, setLoading] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(survey?.isCompleted);

  const targetPath = useMemo(() => {
    const state = location.state as OnboardingLocationState | null;

    const from = state?.from;

    if (!from?.pathname || from.pathname === "/onboarding") {
      return "/dashboard";
    }

    return `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`;
  }, [location.state]);

  useEffect(() => {
    let cancelled = false;

    const loadSurvey = async () => {
      setLoading(true);

      try {
        const result = await getForecastSurvey();

        if (cancelled) {
          return;
        }

        setSurvey(result);

        const nextCurrency = result.currency || settingsCurrency || "VND";

        setSelectedCurrency(nextCurrency);

        setMonthlyBudget(
          result.monthlyVariableBudget > 0
            ? formatNumberForInput(
                result.monthlyVariableBudget,
                nextCurrency,
              )
            : "",
        );

        setWeekendMultiplier(
          clamp(
            result.weekendMultiplier || DEFAULT_WEEKEND_MULTIPLIER,
            MIN_WEEKEND_MULTIPLIER,
            MAX_WEEKEND_MULTIPLIER,
          ),
        );

        setActiveSpendingDays(
          clampInteger(result.activeSpendingDaysPerWeek || 7, 1, 7),
        );
      } catch (error) {
        console.error("Load forecast survey error:", error);

        if (!cancelled) {
          toast.error(getErrorMessage(error, t.survey.loadError));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadSurvey();

    return () => {
      cancelled = true;
    };
  }, [settingsCurrency, t]);

  const handleCurrencyChange = (nextCurrency: string) => {
    const currentValue = parseInputToNumber(monthlyBudget, selectedCurrency);

    setSelectedCurrency(nextCurrency);

    setMonthlyBudget(
      currentValue > 0
        ? formatNumberForInput(currentValue, nextCurrency)
        : "",
    );
  };

  const handleWeekendMultiplierChange = (value: number) => {
    if (!Number.isFinite(value)) {
      return;
    }

    setWeekendMultiplier(
      roundOneDecimal(
        clamp(value, MIN_WEEKEND_MULTIPLIER, MAX_WEEKEND_MULTIPLIER),
      ),
    );
  };

  const handleActiveSpendingDaysChange = (value: string) => {
    if (value === "") {
      setActiveSpendingDays(0);
      return;
    }

    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return;
    }

    setActiveSpendingDays(clampInteger(parsed, 1, 7));
  };

  const handleSubmit = async () => {
    const budget = parseInputToNumber(monthlyBudget, selectedCurrency);

    if (!Number.isFinite(budget) || budget <= 0) {
      toast.error(t.survey.needAmount);
      return;
    }

    if (
      weekendMultiplier < MIN_WEEKEND_MULTIPLIER ||
      weekendMultiplier > MAX_WEEKEND_MULTIPLIER
    ) {
      toast.error(t.survey.badMultiplier);
      return;
    }

    if (
      !Number.isInteger(activeSpendingDays) ||
      activeSpendingDays < 1 ||
      activeSpendingDays > 7
    ) {
      toast.error(t.survey.badDays);
      return;
    }

    const payload: SaveForecastSurveyPayload = {
      currency: selectedCurrency.trim().toUpperCase(),

      monthlyVariableBudget: budget,

      weekendMultiplier: roundOneDecimal(weekendMultiplier),

      activeSpendingDaysPerWeek: activeSpendingDays,
    };

    setSubmitting(true);

    try {
      const result = await saveForecastSurvey(payload);

      setSurvey(result);

      clearSurveySkip();
      toast.success(
        isEditing ? t.survey.updated : t.survey.completed,
      );

      navigate(targetPath, {
        replace: true,
      });
    } catch (error) {
      console.error("Save forecast survey error:", error);

      toast.error(getErrorMessage(error, t.survey.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = () => {
    if (!isEditing) skipSurvey();
    navigate(targetPath, { replace: true });
  };

  const formatTimes = (value: number) =>
    `${value.toLocaleString(language === "vi" ? "vi-VN" : "en-US")} ${t.survey.times}`;

  if (loading) {
    return <SurveyPageSkeleton />;
  }

  return (
    <div
      className="min-h-screen bg-subtle pt-3"
    >
      <main
        className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface p-2 shadow-overlay sm:p-4"
      >
        <header className="text-center">
          <h1
            className="text-2xl font-semibold text-ink sm:text-3xl"
          >
            {t.survey.title}
          </h1>

          <p
            className="mx-auto mt-3 max-w-xl text-sm font-normal leading-6 text-muted"
          >
            {t.survey.intro}
          </p>
        </header>

        <div className="mt-3 space-y-3">
          <SurveyQuestion
            number={1}
            title={t.survey.q1}
            hint={t.survey.q1Hint}
          >
            <div
              className="flex items-stretch gap-3 rounded-lg border border-line bg-subtle p-2"
            >
              <input
                type="text"
                value={monthlyBudget}
                onChange={(event) =>
                  setMonthlyBudget(
                    formatInputByCurrency(event.target.value, selectedCurrency),
                  )
                }
                inputMode="decimal"
                aria-label={t.survey.q1}
                placeholder={t.survey.amountPlaceholder}
                disabled={submitting}
                className="min-w-0 flex-1 bg-transparent p-2 text-lg font-semibold text-ink outline-none placeholder:text-muted disabled:opacity-60"
              />

              <select
                aria-label={t.survey.currency}
                value={selectedCurrency}
                onChange={(event) => handleCurrencyChange(event.target.value)}
                disabled={submitting}
                className="rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-primary outline-none disabled:opacity-60"
              >
                {CURRENCIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code}
                  </option>
                ))}
              </select>
            </div>
          </SurveyQuestion>

          <SurveyQuestion
            number={2}
            title={t.survey.q2}
          >
            <div
              className="rounded-lg border border-line bg-subtle p-3"
            >
              <div
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <p
                  className="text-sm font-semibold text-ink"
                >
                  {t.survey[getWeekendSpendingKey(weekendMultiplier)]}
                </p>

                <div
                  className="flex items-center gap-2 self-start sm:self-auto"
                >
                  <input
                    aria-label={t.survey.q2}
                    type="number"
                    min={MIN_WEEKEND_MULTIPLIER}
                    max={MAX_WEEKEND_MULTIPLIER}
                    step={0.1}
                    value={weekendMultiplier}
                    onChange={(event) =>
                      handleWeekendMultiplierChange(Number(event.target.value))
                    }
                    disabled={submitting}
                    className="w-20 rounded-xl border border-line bg-surface px-3 py-2 text-center text-sm font-semibold text-primary outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
                  />

                  <span
                    className="text-sm font-semibold text-muted"
                  >
                    {t.survey.times}
                  </span>
                </div>
              </div>

              <input
                aria-label={t.survey.q2}
                type="range"
                min={MIN_WEEKEND_MULTIPLIER}
                max={MAX_WEEKEND_MULTIPLIER}
                step={0.1}
                value={weekendMultiplier}
                onChange={(event) =>
                  handleWeekendMultiplierChange(Number(event.target.value))
                }
                disabled={submitting}
                className="mt-2 w-full accent-primary disabled:cursor-not-allowed disabled:opacity-60"
              />

              <div
                className="mt-2 grid grid-cols-3 gap-2 text-sm font-medium text-muted"
              >
                <span>
                  {formatTimes(MIN_WEEKEND_MULTIPLIER)}
                  <span className="block">{t.survey.lowLabel}</span>
                </span>

                <span className="text-center">
                  {formatTimes(1)}
                  <span className="block">{t.survey.midLabel}</span>
                </span>

                <span className="text-right">
                  {formatTimes(MAX_WEEKEND_MULTIPLIER)}
                  <span className="block">{t.survey.highLabel}</span>
                </span>
              </div>
            </div>
          </SurveyQuestion>

          <SurveyQuestion
            number={3}
            title={t.survey.q3}
          >
            <div
              className="flex items-center gap-3 rounded-lg border border-line bg-subtle p-3"
            >
              <input
                aria-label={t.survey.q3}
                type="number"
                min={1}
                max={7}
                step={1}
                value={activeSpendingDays > 0 ? activeSpendingDays : ""}
                onChange={(event) =>
                  handleActiveSpendingDaysChange(event.target.value)
                }
                disabled={submitting}
                className="w-24 rounded-xl border border-line bg-surface px-4 py-3 text-center text-lg font-semibold text-ink outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
              />

              <span
                className="text-sm font-semibold text-muted"
              >
                {t.survey.ofWeek}
              </span>
            </div>
          </SurveyQuestion>
        </div>

        <div
          className="mt-3 flex flex-col-reverse justify-end gap-2 sm:flex-row"
        >
          <button
            type="button"
            onClick={handleSkip}
            disabled={submitting}
            className="btn-secondary min-h-12 px-7"
          >
            {isEditing ? t.common.cancel : t.survey.skip}
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-7 py-4 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {submitting
              ? t.quick.saving
              : isEditing
                ? t.common.saveChanges
                : t.survey.done}

            {!submitting && <ArrowRight size={18} />}
          </button>
        </div>
      </main>
    </div>
  );
}

function SurveyQuestion({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="rounded-xl border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary"
        >
          {number}
        </span>

        <div className="min-w-0 flex-1">
          <h2
            className="text-sm font-semibold leading-6 text-ink sm:text-base"
          >
            {title}
          </h2>

          {hint && (
            <p
              className="mt-1 text-sm font-medium leading-5 text-muted"
            >
              {hint}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4">{children}</div>
    </section>
  );
}

function SurveyPageSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-subtle"
    >
      <div className="text-center">
        <div
          className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-line border-t-primary"
        />

        <p
          className="mt-4 text-sm font-medium text-muted"
        >
          {t.survey.loading}
        </p>
      </div>
    </div>
  );
}

function getWeekendSpendingKey(multiplier: number) {
  if (multiplier <= 0.3) {
    return "w1";
  }

  if (multiplier < 0.9) {
    return "w2";
  }

  if (multiplier <= 1.1) {
    return "w3";
  }

  if (multiplier < 2) {
    return "w4";
  }

  if (multiplier < 4) {
    return "w5";
  }

  return "w6";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function clampInteger(value: number, min: number, max: number) {
  return Math.round(clamp(value, min, max));
}

function roundOneDecimal(value: number) {
  return Math.round(value * 10) / 10;
}
