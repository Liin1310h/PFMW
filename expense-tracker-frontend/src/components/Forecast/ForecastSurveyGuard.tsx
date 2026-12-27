import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";

import { getForecastSurvey } from "../../services/forecastSurveyService";
import type { ForecastSurvey } from "../../types/forecastSurvey";
import { useTranslation } from "../../hook/useTranslation";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { isSurveySkipped } from "../../utils/surveySkip";

type LoadState = "loading" | "ready" | "error";

export default function ForecastSurveyGuard() {
  const location = useLocation();
  const { t } = useTranslation();

  const [survey, setSurvey] = useState<ForecastSurvey | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState("");

  const loadSurvey = useCallback(async () => {
    setLoadState("loading");
    setErrorMessage("");

    try {
      const result = await getForecastSurvey();
      setSurvey(result);
      setLoadState("ready");
    } catch (error) {
      console.error("Load forecast survey status error:", error);
      setSurvey(null);
      setErrorMessage(
        getErrorMessage(error, t.survey.checkFailed),
      );
      setLoadState("error");
    }
  }, [t]);

  useEffect(() => {
    void loadSurvey();
  }, [loadSurvey]);

  if (loadState === "loading") {
    return <SurveyGuardSkeleton />;
  }

  if (loadState === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-subtle p-5">
        <section className="w-full max-w-md rounded-xl border border-line bg-surface p-7 text-center shadow-overlay">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <AlertTriangle size={25} />
          </div>

          <h1 className="mt-4 text-lg font-semibold text-ink">
            {t.survey.checkFailed}
          </h1>

          <p className="mt-2 text-sm font-normal leading-6 text-muted">
            {errorMessage}
          </p>

          <button
            type="button"
            onClick={() => void loadSurvey()}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong"
          >
            <RefreshCw size={16} />
            {t.dashboard.retry}
          </button>
        </section>
      </div>
    );
  }

  if (!survey?.isCompleted && !isSurveySkipped()) {
    return (
      <Navigate
        to="/onboarding"
        replace
        state={{
          from: {
            pathname: location.pathname,
            search: location.search,
            hash: location.hash,
          },
        }}
      />
    );
  }

  return <Outlet />;
}

function SurveyGuardSkeleton() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-subtle">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-line border-t-primary" />

        <p className="mt-4 text-sm font-medium text-muted">
          {t.survey.preparing}
        </p>
      </div>
    </div>
  );
}
