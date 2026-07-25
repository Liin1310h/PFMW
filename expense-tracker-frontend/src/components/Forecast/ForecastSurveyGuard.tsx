import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";

import { getForecastSurvey } from "../../services/forecastSurveyService";
import type { ForecastSurvey } from "../../types/forecastSurvey";
import { getErrorMessage } from "../../utils/getErrorMessage";

type LoadState = "loading" | "ready" | "error";

export default function ForecastSurveyGuard() {
  const location = useLocation();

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
        getErrorMessage(
          error,
          "Không thể kiểm tra trạng thái khảo sát dự báo.",
        ),
      );
      setLoadState("error");
    }
  }, []);

  useEffect(() => {
    void loadSurvey();
  }, [loadSurvey]);

  if (loadState === "loading") {
    return <SurveyGuardSkeleton />;
  }

  if (loadState === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4E7C5] p-5 dark:bg-[#1D3023]">
        <section className="w-full max-w-md rounded-[2rem] border border-[#D6B56D]/45 bg-[#FFF9E8] p-7 text-center shadow-[0_28px_80px_rgba(38,59,43,0.15)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#C86B3C]/12 text-[#C86B3C]">
            <AlertTriangle size={25} />
          </div>

          <h1 className="mt-4 text-lg font-black text-[#263B2B] dark:text-[#F4E7C5]">
            Không thể kiểm tra khảo sát
          </h1>

          <p className="mt-2 text-sm font-semibold leading-6 text-[#7A6F45] dark:text-[#F4E7C5]/55">
            {errorMessage}
          </p>

          <button
            type="button"
            onClick={() => void loadSurvey()}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#C86B3C] px-6 py-3 text-xs font-black uppercase text-[#FFF4D8] transition-all hover:bg-[#9F4D2E]"
          >
            <RefreshCw size={16} />
            Thử lại
          </button>
        </section>
      </div>
    );
  }

  if (!survey?.isCompleted) {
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
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4E7C5] dark:bg-[#1D3023]">
      <div className="text-center">
        <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-[#D6B56D]/35 border-t-[#C86B3C]" />

        <p className="mt-4 text-[10px] font-black uppercase tracking-[0.2em] text-[#6F8F72] dark:text-[#D6B56D]">
          Đang chuẩn bị dữ liệu cá nhân
        </p>
      </div>
    </div>
  );
}
