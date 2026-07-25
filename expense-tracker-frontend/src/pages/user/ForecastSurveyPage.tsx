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
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  formatInputByCurrency,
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
      return "/";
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
            ? formatInputByCurrency(
                String(result.monthlyVariableBudget),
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
          toast.error(getErrorMessage(error, "Không thể tải phiếu khảo sát."));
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
  }, [settingsCurrency]);

  const handleCurrencyChange = (nextCurrency: string) => {
    const currentValue = parseInputToNumber(monthlyBudget, selectedCurrency);

    setSelectedCurrency(nextCurrency);

    setMonthlyBudget(
      currentValue > 0
        ? formatInputByCurrency(String(currentValue), nextCurrency)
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
      toast.error("Vui lòng nhập số tiền chi tiêu cá nhân mỗi tháng.");
      return;
    }

    if (
      weekendMultiplier < MIN_WEEKEND_MULTIPLIER ||
      weekendMultiplier > MAX_WEEKEND_MULTIPLIER
    ) {
      toast.error("Hệ số chi tiêu cuối tuần phải từ 0.1 đến 5.");
      return;
    }

    if (
      !Number.isInteger(activeSpendingDays) ||
      activeSpendingDays < 1 ||
      activeSpendingDays > 7
    ) {
      toast.error("Số ngày tiêu tiền trong tuần phải từ 1 đến 7.");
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

      toast.success(
        isEditing
          ? "Đã cập nhật phiếu khảo sát."
          : "Đã hoàn thành phiếu khảo sát.",
      );

      navigate(targetPath, {
        replace: true,
      });
    } catch (error) {
      console.error("Save forecast survey error:", error);

      toast.error(getErrorMessage(error, "Không thể lưu phiếu khảo sát."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <SurveyPageSkeleton />;
  }

  return (
    <div
      className="min-h-screen bg-[#F4E7C5]
       dark:bg-[#1D3023] pt-3"
    >
      <main
        className="mx-auto w-full max-w-3xl
        rounded-[2rem] border
        border-[#D6B56D]/45
        bg-[#FFF9E8] p-2
        shadow-[0_24px_70px_rgba(38,59,43,0.14)]
        dark:border-[#F4E7C5]/10
        dark:bg-[#263B2B]
        sm:p-4"
      >
        <header className="text-center">
          <h1
            className="text-2xl font-black
            text-[#263B2B]
            dark:text-[#F4E7C5]
            sm:text-3xl"
          >
            Phiếu khảo sát
          </h1>

          <p
            className="mx-auto mt-3 max-w-xl
            text-sm font-semibold leading-6
            text-[#7A6F45]
            dark:text-[#F4E7C5]/55"
          >
            Thông tin này chỉ được dùng để phục vụ cho việc dự báo xu hướng chi
            tiêu.
          </p>
        </header>

        <div className="mt-3 space-y-3">
          <SurveyQuestion
            number={1}
            title="Mỗi tháng bạn dành bao nhiêu tiền cho chi tiêu cá nhân?"
            hint="Không bao gồm các khoản cố định như tiền nhà hoặc hóa đơn định kỳ."
          >
            <div
              className="flex items-stretch gap-3
              rounded-2xl border
              border-[#D6B56D]/40
              bg-[#F4E7C5]/45 p-2
              dark:border-[#F4E7C5]/10
              dark:bg-[#F4E7C5]/5"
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
                placeholder="Nhập số tiền"
                disabled={submitting}
                className="min-w-0 flex-1
                bg-transparent p-2
                text-lg font-black
                text-[#263B2B] outline-none
                placeholder:text-[#7A6F45]/45
                disabled:opacity-60
                dark:text-[#F4E7C5]
                dark:placeholder:text-[#F4E7C5]/30"
              />

              <select
                value={selectedCurrency}
                onChange={(event) => handleCurrencyChange(event.target.value)}
                disabled={submitting}
                className="rounded-xl border
                border-[#D6B56D]/45
                bg-[#FFF9E8] px-3
                text-sm font-black
                text-[#9F4D2E] outline-none
                disabled:opacity-60
                dark:border-[#F4E7C5]/10
                dark:bg-[#263B2B]
                dark:text-[#D6B56D]"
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
            title="Trung bình một ngày cuối tuần, bạn chi tiêu gấp bao nhiêu lần một ngày trong tuần?"
          >
            <div
              className="rounded-2xl border
              border-[#D6B56D]/40
              bg-[#F4E7C5]/45 p-3
              dark:border-[#F4E7C5]/10
              dark:bg-[#F4E7C5]/5"
            >
              <div
                className="flex flex-col
                gap-2 sm:flex-row
                sm:items-center
                sm:justify-between"
              >
                <p
                  className="text-sm font-black
                    text-[#263B2B]
                    dark:text-[#F4E7C5]"
                >
                  {getWeekendSpendingLabel(weekendMultiplier)}
                </p>

                <div
                  className="flex items-center
                  gap-2 self-start
                  sm:self-auto"
                >
                  <input
                    type="number"
                    min={MIN_WEEKEND_MULTIPLIER}
                    max={MAX_WEEKEND_MULTIPLIER}
                    step={0.1}
                    value={weekendMultiplier}
                    onChange={(event) =>
                      handleWeekendMultiplierChange(Number(event.target.value))
                    }
                    disabled={submitting}
                    className="w-20 rounded-xl
                    border border-[#D6B56D]/45
                    bg-[#FFF9E8] px-3 py-2
                    text-center text-sm
                    font-black text-[#C86B3C]
                    outline-none
                    focus:ring-2
                    focus:ring-[#C86B3C]/20
                    disabled:opacity-60
                    dark:border-[#F4E7C5]/10
                    dark:bg-[#263B2B]"
                  />

                  <span
                    className="text-sm
                    font-black text-[#7A6F45]
                    dark:text-[#F4E7C5]/55"
                  >
                    lần
                  </span>
                </div>
              </div>

              <input
                type="range"
                min={MIN_WEEKEND_MULTIPLIER}
                max={MAX_WEEKEND_MULTIPLIER}
                step={0.1}
                value={weekendMultiplier}
                onChange={(event) =>
                  handleWeekendMultiplierChange(Number(event.target.value))
                }
                disabled={submitting}
                className="mt-2 w-full
                accent-[#C86B3C]
                disabled:cursor-not-allowed
                disabled:opacity-60"
              />

              <div
                className="mt-2 grid
                grid-cols-3 gap-2
                text-[10px] font-bold
                text-[#7A6F45]
                dark:text-[#F4E7C5]/45"
              >
                <span>
                  0.1 lần
                  <span className="block">Gần như không chi</span>
                </span>

                <span className="text-center">
                  1 lần
                  <span className="block">Tương đương</span>
                </span>

                <span className="text-right">
                  5 lần
                  <span className="block">Cao hơn nhiều</span>
                </span>
              </div>
            </div>
          </SurveyQuestion>

          <SurveyQuestion
            number={3}
            title="Bạn thường tiêu tiền bao nhiêu ngày trong tuần?"
          >
            <div
              className="flex items-center gap-3
              rounded-2xl border
              border-[#D6B56D]/40
              bg-[#F4E7C5]/45 p-3
              dark:border-[#F4E7C5]/10
              dark:bg-[#F4E7C5]/5"
            >
              <input
                type="number"
                min={1}
                max={7}
                step={1}
                value={activeSpendingDays > 0 ? activeSpendingDays : ""}
                onChange={(event) =>
                  handleActiveSpendingDaysChange(event.target.value)
                }
                disabled={submitting}
                className="w-24 rounded-xl
                border border-[#D6B56D]/45
                bg-[#FFF9E8] px-4 py-3
                text-center text-lg font-black
                text-[#263B2B] outline-none
                focus:ring-2
                focus:ring-[#C86B3C]/20
                disabled:opacity-60
                dark:border-[#F4E7C5]/10
                dark:bg-[#263B2B]
                dark:text-[#F4E7C5]"
              />

              <span
                className="text-sm font-black
                text-[#7A6F45]
                dark:text-[#F4E7C5]/60"
              >
                /7 ngày
              </span>
            </div>
          </SurveyQuestion>
        </div>

        <div
          className="mt-3 flex
          justify-end"
        >
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className="inline-flex w-full
            items-center justify-center
            gap-2 rounded-2xl
            bg-[#C86B3C] px-7 py-4
            text-xs font-black uppercase
            tracking-wider
            text-[#FFF4D8]
            transition-all
            hover:bg-[#9F4D2E]
            disabled:cursor-not-allowed
            disabled:opacity-60
            sm:w-auto"
          >
            {submitting
              ? "Đang lưu..."
              : isEditing
                ? "Lưu thay đổi"
                : "Hoàn thành"}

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
      className="rounded-[1.5rem]
      border border-[#D6B56D]/35
      bg-white/35 p-4
      dark:border-[#F4E7C5]/10
      dark:bg-white/[0.03]
      sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-8 w-8
          shrink-0 items-center
          justify-center rounded-full
          bg-[#6F8F72]
          text-xs font-black
          text-[#FFF4D8]"
        >
          {number}
        </span>

        <div className="min-w-0 flex-1">
          <h2
            className="text-sm font-black
            leading-6 text-[#263B2B]
            dark:text-[#F4E7C5]
            sm:text-base"
          >
            {title}
          </h2>

          {hint && (
            <p
              className="mt-1 text-xs
              font-semibold leading-5
              text-[#7A6F45]
              dark:text-[#F4E7C5]/45"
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
  return (
    <div
      className="flex min-h-screen
      items-center justify-center
      bg-[#F4E7C5]
      dark:bg-[#1D3023]"
    >
      <div className="text-center">
        <div
          className="mx-auto h-12 w-12
          animate-spin rounded-full
          border-4
          border-[#D6B56D]/35
          border-t-[#C86B3C]"
        />

        <p
          className="mt-4 text-[10px]
          font-black uppercase
          tracking-[0.2em]
          text-[#6F8F72]
          dark:text-[#D6B56D]"
        >
          Đang tải phiếu khảo sát
        </p>
      </div>
    </div>
  );
}

function getWeekendSpendingLabel(multiplier: number) {
  if (multiplier <= 0.3) {
    return "Cuối tuần gần như không chi tiêu";
  }

  if (multiplier < 0.9) {
    return "Cuối tuần chi ít hơn ngày thường";
  }

  if (multiplier <= 1.1) {
    return "Cuối tuần chi tương đương ngày thường";
  }

  if (multiplier < 2) {
    return "Cuối tuần chi cao hơn một chút";
  }

  if (multiplier < 4) {
    return "Cuối tuần chi cao hơn nhiều";
  }

  return "Cuối tuần thường có khoản chi lớn";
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
