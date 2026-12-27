import { useState, useMemo, useEffect } from "react";
import dayjs from "dayjs";
import "dayjs/locale/vi";
import "dayjs/locale/en";
import isBetween from "dayjs/plugin/isBetween";
import { useSettings } from "../../context/SettingsContext";
import Layout from "../Layout";
import LayoutSkeleton from "../LayoutSkeleton";
import { useTranslation } from "../../hook/useTranslation";
import { useNavigate } from "react-router-dom";
import { formatMoney } from "../../utils/formatMoney";
import {
  getCategoriesInPeriod,
  getDailySummary,
  getMonthOutlook,
  type MonthOutlook,
} from "../../services/analyticsService";
import PeriodNav from "../../components/Base/PeriodNav";
import SegmentedControl from "../../components/Base/SegmentedControl";
import SummaryStrip from "../../components/Base/SummaryStrip";
import { formatCompact } from "../../theme/chartTheme";

dayjs.extend(isBetween);

type DailySummaryState = {
  dates: string[];
  incomes: number[];
  expenses: number[];
};

type ViewMode = "week" | "month";

/** Ô lịch trên điện thoại chỉ rộng khoảng 45px: bỏ dấu cách, từ 10 tr bỏ số lẻ. */
const formatCell = (value: number, language: string) =>
  (language === "vi" && value >= 10_000_000 && value < 1_000_000_000
    ? `${Math.round(value / 1_000_000)}tr`
    : formatCompact(value, language)
  ).replace(" ", "");

type CategoryChart = { labels?: string[]; values?: number[] };

export default function Analytics() {
  const { language, currency } = useSettings();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [pageLoading, setPageLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [currentDate, setCurrentDate] = useState(dayjs());

  const [summary, setSummary] = useState<DailySummaryState | null>(null);
  const [categoryChart, setCategoryChart] = useState<CategoryChart | null>(null);

  const [outlook, setOutlook] = useState<MonthOutlook | null>(null);

  useEffect(() => {
    dayjs.locale(language === "vi" ? "vi" : "en");
  }, [language]);

  const calendarDays = useMemo(() => {
    if (viewMode === "week") {
      const start = currentDate.startOf("week");
      return Array.from({ length: 7 }, (_, i) => start.add(i, "day"));
    }

    const start = currentDate.startOf("month").startOf("week");
    const end = currentDate.endOf("month").endOf("week");
    const days = [];
    let d = start;

    while (d.isBefore(end) || d.isSame(end, "day")) {
      days.push(d);
      d = d.add(1, "day");
    }

    return days;
  }, [currentDate, viewMode]);

  const weekDays = useMemo(() => {
    // Lấy từ chính các ô lịch: tuần bắt đầu CN hay T2 tùy ngôn ngữ của dayjs.
    return calendarDays
      .slice(0, 7)
      .map((date) => date.locale(language).format("dd"));
  }, [calendarDays, language]);

  const viewModes: { value: ViewMode; label: string }[] = [
    { value: "week", label: t.common.week },
    { value: "month", label: t.common.month },
  ];

  const periodLabel = useMemo(() => {
    if (viewMode === "week") {
      const start = calendarDays[0];
      const end = calendarDays[calendarDays.length - 1];

      return `${start.format("DD/MM")} - ${end.format("DD/MM/YYYY")}`;
    }

    return currentDate.format("MM/YYYY");
  }, [calendarDays, currentDate, viewMode]);

  useEffect(() => {
    if (!currency) return;

    let cancelled = false;

    const fetchDailySummary = async () => {
      try {
        setSummaryLoading(true);

        const fromDate =
          viewMode === "month"
            ? currentDate.startOf("month").startOf("day").toDate()
            : currentDate.startOf("week").startOf("day").toDate();

        const toDate =
          viewMode === "month"
            ? currentDate.endOf("month").endOf("day").toDate()
            : currentDate.endOf("week").endOf("day").toDate();

        const data = await getDailySummary(currency, fromDate, toDate);

        if (cancelled) return;

        setSummary({
          dates: data?.labels || [],
          incomes: data?.incomes || [],
          expenses: data?.expenses || [],
        });
      } catch (err) {
        if (cancelled) return;

        console.error(err);
        setSummary(null);
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
          setPageLoading(false);
        }
      }
    };

    fetchDailySummary();

    return () => {
      cancelled = true;
    };
  }, [currentDate, viewMode, currency]);

  useEffect(() => {
    if (!currency) return;

    let cancelled = false;

    const fetchCategoryChart = async () => {
      try {
        setCategoryLoading(true);

        // Cùng khoảng ngày với phần tổng ở trên.
        const data = await getCategoriesInPeriod(
          currency,
          currentDate.startOf(viewMode).toDate(),
          currentDate.endOf(viewMode).toDate(),
        );

        if (cancelled) return;

        setCategoryChart(data);
      } catch (err) {
        if (cancelled) return;

        console.error(err);
        setCategoryChart(null);
      } finally {
        if (!cancelled) {
          setCategoryLoading(false);
        }
      }
    };

    fetchCategoryChart();

    return () => {
      cancelled = true;
    };
  }, [currency, currentDate, viewMode]);

  useEffect(() => {
    if (!currency) return;

    let cancelled = false;

    getMonthOutlook(currency)
      .then((data) => {
        if (!cancelled) setOutlook(data);
      })
      .catch((error) => {
        console.error("Month outlook error:", error);
        if (!cancelled) setOutlook(null);
      });

    return () => {
      cancelled = true;
    };
  }, [currency]);

  const getDailyStats = (date: dayjs.Dayjs) => {
    const dateStr = date.format("YYYY-MM-DD");

    if (!summary) return { income: 0, expense: 0 };

    const index = summary.dates.indexOf(dateStr);

    if (index === -1) return { income: 0, expense: 0 };

    return {
      income: Number(summary.incomes[index] || 0),
      expense: Number(summary.expenses[index] || 0),
    };
  };

  const periodSummary = useMemo(() => {
    if (!summary) {
      return {
        totalIncome: 0,
        totalExpense: 0,
        netBalance: 0,
        savingRate: 0,
        expenseRatio: 0,
        averageDailyExpense: 0,
        highestExpenseDay: null as null | {
          date: string;
          amount: number;
        },
        activeDays: 0,
      };
    }

    const totalIncome = summary.incomes.reduce(
      (a: number, b: number) => a + Number(b || 0),
      0,
    );

    const totalExpense = summary.expenses.reduce(
      (a: number, b: number) => a + Number(b || 0),
      0,
    );

    const netBalance = totalIncome - totalExpense;

    const savingRate =
      totalIncome > 0 ? Math.round((netBalance / totalIncome) * 100) : 0;

    const expenseRatio =
      totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : 0;

    const daysInCurrentPeriod = calendarDays.filter((d) => {
      if (viewMode === "month") return d.isSame(currentDate, "month");
      return true;
    });

    const today = dayjs();

    const elapsedDays = daysInCurrentPeriod.filter((d) => {
      if (currentDate.isSame(today, "month")) {
        return d.isSame(today, "day") || d.isBefore(today, "day");
      }

      if (currentDate.isBefore(today, "month")) {
        return true;
      }

      return false;
    });

    const activeDays = Math.max(
      1,
      elapsedDays.length || daysInCurrentPeriod.length,
    );

    const averageDailyExpense = totalExpense / activeDays;

    let highestExpenseDay = null as null | { date: string; amount: number };

    summary.dates.forEach((date, index) => {
      const amount = Number(summary.expenses[index] || 0);

      if (!highestExpenseDay || amount > highestExpenseDay.amount) {
        highestExpenseDay = {
          date,
          amount,
        };
      }
    });

    return {
      totalIncome,
      totalExpense,
      netBalance,
      savingRate,
      expenseRatio,
      averageDailyExpense,
      highestExpenseDay,
      activeDays,
    };
  }, [calendarDays, currentDate, summary, viewMode]);

  const topCategories = useMemo(() => {
    const categoryLabels = categoryChart?.labels || [];
    const values = categoryChart?.values || [];
    const total = values.reduce(
      (sum, item) => sum + Number(item || 0),
      0,
    );

    return categoryLabels
      .map((label, index) => {
        const value = Number(values[index] || 0);

        return {
          label,
          value,
          percent: total > 0 ? Math.round((value / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [categoryChart]);

  const movePeriod = (direction: "prev" | "next") => {
    setCurrentDate((prev) =>
      direction === "prev" ? prev.subtract(1, viewMode) : prev.add(1, viewMode),
    );
  };

  const isCurrentMonthDate = (date: dayjs.Dayjs) => {
    if (viewMode === "week") return true;
    return date.month() === currentDate.month();
  };

  const isToday = (date: dayjs.Dayjs) => {
    return date.isSame(dayjs(), "day");
  };

  const goToHistoryByDate = (date: dayjs.Dayjs) => {
    const dateStr = date.format("YYYY-MM-DD");
    navigate(`/history?date=${dateStr}`);
  };

  if (pageLoading) return <LayoutSkeleton />;

  const highestDay = periodSummary.highestExpenseDay;

  const details: { label: string; value: string; note?: string }[] = [
    {
      label: t.analytics.avgPerDay,
      value: formatMoney(
        Math.round(periodSummary.averageDailyExpense),
        currency,
      ),
    },
    {
      label: t.analytics.topDay,
      value: highestDay
        ? `${formatMoney(highestDay.amount, currency)} (${dayjs(highestDay.date).format("DD/MM")})`
        : "--",
    },
    // Tháng đã qua thì tổng chi chính là kết quả, không cần ước tính.
    ...(viewMode === "month" && outlook && currentDate.isSame(dayjs(), "month")
      ? [
          {
            label: t.analytics.monthEstimate,
            value: formatMoney(
              Math.round(outlook.estimatedTotal),
              currency,
            ),
            note:
              outlook.plannedAmount > 0
                ? t.analytics.plannedIncluded.replace(
                    "{amount}",
                    formatMoney(Math.round(outlook.plannedAmount), currency),
                  )
                : undefined,
          },
        ]
      : []),
  ];

  return (
    <Layout>
      <div className="h-full overflow-y-auto pb-6">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PeriodNav
              onPrev={() => movePeriod("prev")}
              onNext={() => movePeriod("next")}
              disabled={summaryLoading}
            >
              {periodLabel}
            </PeriodNav>
            <SegmentedControl
              label={t.analytics.viewPeriod}
              value={viewMode}
              options={viewModes}
              onChange={setViewMode}
            />
          </div>

          <SummaryStrip
            items={[
              {
                label: t.analytics.totalExpense,
                value: formatMoney(periodSummary.totalExpense, currency),
              },
              {
                label: t.analytics.totalIncome,
                value: formatMoney(periodSummary.totalIncome, currency),
              },
              {
                label: t.analytics.net,
                value: formatMoney(periodSummary.netBalance, currency),
                danger: periodSummary.netBalance < 0,
              },
              {
                label: t.analytics.kept,
                value: `${periodSummary.savingRate}%`,
              },
            ]}
          />

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <section className="panel p-3 sm:p-5" aria-busy={summaryLoading}>
              <h2 className="mb-3 text-lg font-semibold">{t.analytics.calendar}</h2>

              <div className="mb-1 grid grid-cols-7 text-center text-sm text-muted">
                {weekDays.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>

              <div
                className={`grid grid-cols-7 border-l border-t border-line transition-opacity ${
                  summaryLoading ? "opacity-50" : ""
                }`}
              >
                {calendarDays.map((date) => {
                  const { income, expense } = getDailyStats(date);
                  const inPeriod = isCurrentMonthDate(date);
                  const today = isToday(date);

                  return (
                    <button
                      key={date.format("YYYY-MM-DD")}
                      type="button"
                      disabled={!inPeriod}
                      onClick={() => goToHistoryByDate(date)}
                      aria-label={`${date.format("DD/MM")}: chi ${formatMoney(expense, currency)}, thu ${formatMoney(income, currency)}`}
                      className={`flex min-h-16 min-w-0 flex-col items-start border-b border-r border-line px-0.5 py-1 text-left transition-colors sm:min-h-20 sm:p-2 ${
                        today ? "bg-primary-soft" : ""
                      } ${inPeriod ? "hover:bg-subtle" : "bg-paper"}`}
                    >
                      <span
                        className={`text-sm ${
                          today ? "font-semibold text-primary" : "text-muted"
                        }`}
                      >
                        {inPeriod ? date.date() : ""}
                      </span>
                      {expense > 0 && (
                        <span className="whitespace-nowrap text-xs font-medium sm:text-sm">
                          <span className="sm:hidden">{formatCell(expense, language)}</span>
                          <span className="hidden sm:inline">
                            {formatCompact(expense, language)}
                          </span>
                        </span>
                      )}
                      {income > 0 && (
                        <span className="whitespace-nowrap text-xs font-medium text-primary sm:text-sm">
                          <span className="sm:hidden">+{formatCell(income, language)}</span>
                          <span className="hidden sm:inline">
                            +{formatCompact(income, language)}
                          </span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-sm text-muted">
                {t.analytics.pickDay}
              </p>
            </section>

            <section className="panel p-4 sm:p-5" aria-busy={categoryLoading}>
              <h2 className="text-lg font-semibold">{t.analytics.byCategory}</h2>
              <p className="mb-4 text-sm text-muted">
                {periodLabel}
              </p>

              {topCategories.length > 0 ? (
                <ul className="space-y-3.5">
                  {topCategories.map((item) => (
                    <li key={item.label}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate">{item.label}</span>
                        <span className="shrink-0 font-medium">
                          {formatMoney(item.value, currency)}{" "}
                          <span className="font-normal text-muted">
                            {item.percent}%
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 bg-subtle">
                        <div
                          className="h-full bg-primary/70"
                          style={{ width: `${Math.min(item.percent, 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">
                  {t.analytics.empty}
                </p>
              )}

              <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
                {details.map((item) => (
                  <div key={item.label} className="flex justify-between gap-4">
                    <dt className="text-muted">{item.label}</dt>
                    <dd className="text-right font-medium">
                      {item.value}
                      {item.note && (
                        <span className="block font-normal text-muted">
                          {item.note}
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
}
