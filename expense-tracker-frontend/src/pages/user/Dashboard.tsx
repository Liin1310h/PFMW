import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getDashboard,
  getRecentTransactions,
} from "../../services/dashboardService";
import { getCategoriesChart, getChart } from "../../services/analyticsService";
import {
  ForecastRiskLevel,
  SpendingPriority,
  getForecastOverview,
  type ForecastOverview,
  type ForecastRecommendation,
  type PlannedExpense,
} from "../../services/forecastService";
import { useNavigate } from "react-router-dom";
import { useSettings } from "../../context/SettingsContext";
import Layout from "../Layout";
import StatCard from "../../components/Base/StatCard";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Gauge,
  Lightbulb,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend,
  ArcElement,
} from "chart.js";
import { Doughnut, Line } from "react-chartjs-2";
import { useTranslation } from "../../hook/useTranslation";
import LayoutSkeleton from "../LayoutSkeleton";
import { formatMoney } from "../../utils/formatMoney";
import { DynamicIcon } from "../../components/Base/DynamicIcon";
import {
  TransactionType,
  type TransactionType as TransactionTypeValue,
} from "../../types/enum";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Filler,
  Legend,
  ArcElement,
);

type RecentTransaction = {
  id: number;
  amount: number;
  currency?: string;
  type: TransactionTypeValue;
  note?: string | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  accountName?: string | null;
  transactionDate?: string;
};

type BalanceChartDto = {
  labels: string[];
  balances: number[];
  currency: string;
};

type CategoryChartDto = {
  labels: string[];
  values: number[];
};

type CategorySnapshot = {
  label: string;
  value: number;
  color: string;
  percent: number;
};

const rangeOptions = ["week", "month"] as const;

const retroPalette = [
  "#C86B3C",
  "#6F8F72",
  "#D6B56D",
  "#5F8A8B",
  "#9F4D2E",
  "#BFA66A",
  "#7A6F45",
  "#E7C87D",
];

const formatDate = (value?: string) => {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
};

const formatFullDate = (value?: string) => {
  if (!value) return "";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
};

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currency } = useSettings();

  const [timeLineRange, setTimeLineRange] = useState<"week" | "month">("week");
  const [categoryRange, setCategoryRange] = useState<"week" | "month">("week");

  const [chartData, setChartData] = useState<BalanceChartDto | null>(null);
  const [categoryChart, setCategoryChart] = useState<CategoryChartDto | null>(
    null,
  );
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [recentTransactions, setRecentTransactions] = useState<
    RecentTransaction[]
  >([]);

  const [forecastData, setForecastData] = useState<ForecastOverview | null>(
    null,
  );
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const [pageLoading, setPageLoading] = useState(true);
  const [balanceChartLoading, setBalanceChartLoading] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(false);

  useEffect(() => {
    if (!currency) return;

    const fetchBaseData = async () => {
      try {
        setPageLoading(true);

        const [dashboard, recent] = await Promise.all([
          getDashboard(currency),
          getRecentTransactions(),
        ]);

        setDashboardData(dashboard);
        setRecentTransactions(recent || []);
      } catch (error) {
        console.error("Dashboard load error:", error);
      } finally {
        setPageLoading(false);
      }
    };

    void fetchBaseData();
  }, [currency]);

  const fetchForecast = useCallback(async () => {
    if (!currency) return;

    try {
      setForecastLoading(true);
      setForecastError(null);

      const forecast = await getForecastOverview(currency, {
        historyDays: 90,
        forecastDays: 7,
        categoryLookbackDays: 28,
        safetyBufferPercent: 10,
        includeTodayInTraining: false,
      });

      setForecastData(forecast);
    } catch (error) {
      console.error("Forecast load error:", error);
      setForecastData(null);
      setForecastError(
        "Không thể tải dự báo lúc này. Hãy kiểm tra ML service và thử lại.",
      );
    } finally {
      setForecastLoading(false);
    }
  }, [currency]);

  useEffect(() => {
    void fetchForecast();
  }, [fetchForecast]);

  useEffect(() => {
    if (!currency) return;

    const fetchBalanceChart = async () => {
      try {
        setBalanceChartLoading(true);
        const chart = await getChart(currency, timeLineRange);
        setChartData(chart);
      } catch (error) {
        console.error("Balance chart load error:", error);
        setChartData(null);
      } finally {
        setBalanceChartLoading(false);
      }
    };

    void fetchBalanceChart();
  }, [currency, timeLineRange]);

  useEffect(() => {
    if (!currency) return;

    const fetchCategoryChart = async () => {
      try {
        setCategoryLoading(true);
        const category = await getCategoriesChart(currency, categoryRange);
        setCategoryChart(category);
      } catch (error) {
        console.error("Category chart load error:", error);
        setCategoryChart(null);
      } finally {
        setCategoryLoading(false);
      }
    };

    void fetchCategoryChart();
  }, [currency, categoryRange]);

  const balance = Number(dashboardData?.balance || 0);
  const totalIncome = Number(dashboardData?.totalIncome || 0);
  const totalExpense = Number(dashboardData?.totalExpense || 0);
  const transactionCount = Number(dashboardData?.transactionCount || 0);

  const generateColors = (count: number) =>
    Array.from(
      { length: count },
      (_, index) => retroPalette[index % retroPalette.length],
    );

  const dynamicLineData = {
    labels: chartData?.labels ?? [],
    datasets: [
      {
        label: "Số dư còn lại",
        data: chartData?.balances ?? [],
        borderColor: "#6F8F72",
        backgroundColor: "rgba(111,143,114,0.14)",
        fill: true,
        tension: 0.42,
        pointBackgroundColor: "#6F8F72",
        pointBorderColor: "#FFF4D8",
        pointBorderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
        borderWidth: 3,
      },
    ],
  };

  const doughnutData = {
    labels: categoryChart?.labels || [],
    datasets: [
      {
        data: categoryChart?.values || [],
        backgroundColor: generateColors(categoryChart?.labels?.length || 0),
        borderColor: "#FFF9E8",
        borderWidth: 3,
        hoverBorderColor: "#263B2B",
        hoverOffset: 8,
      },
    ],
  };

  const topCategories = useMemo<CategorySnapshot[]>(() => {
    const labels = categoryChart?.labels || [];
    const values = categoryChart?.values || [];
    const colors = generateColors(labels.length);
    const total = values.reduce((sum, value) => sum + Number(value || 0), 0);

    return labels
      .map((label, index) => {
        const value = Number(values[index] || 0);

        return {
          label,
          value,
          color: colors[index],
          percent: total > 0 ? Math.round((value / total) * 100) : 0,
        };
      })
      .sort((first, second) => second.value - first.value)
      .slice(0, 5);
  }, [categoryChart]);

  const forecastCurrency = forecastData?.currency || currency;

  const forecastTotal = useMemo(
    () =>
      forecastData?.dailyForecasts.reduce(
        (sum, item) => sum + Number(item.totalAmount || 0),
        0,
      ) ?? 0,
    [forecastData],
  );

  const forecastLowerTotal = useMemo(
    () =>
      forecastData?.dailyForecasts.reduce(
        (sum, item) => sum + Number(item.totalLowerAmount || 0),
        0,
      ) ?? 0,
    [forecastData],
  );

  const forecastUpperTotal = useMemo(
    () =>
      forecastData?.dailyForecasts.reduce(
        (sum, item) => sum + Number(item.totalUpperAmount || 0),
        0,
      ) ?? 0,
    [forecastData],
  );

  const forecastLineData = useMemo(
    () => ({
      labels:
        forecastData?.dailyForecasts.map((item) => formatDate(item.date)) ?? [],
      datasets: [
        {
          label: "Dự báo",
          data:
            forecastData?.dailyForecasts.map((item) => item.totalAmount) ?? [],
          borderColor: "#C86B3C",
          backgroundColor: "rgba(200,107,60,0.14)",
          pointBackgroundColor: "#C86B3C",
          pointBorderColor: "#FFF4D8",
          pointBorderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 6,
          borderWidth: 3,
          tension: 0.38,
          fill: true,
        },
        {
          label: "Kịch bản cao",
          data:
            forecastData?.dailyForecasts.map((item) => item.totalUpperAmount) ??
            [],
          borderColor: "#D6B56D",
          backgroundColor: "transparent",
          pointRadius: 0,
          borderWidth: 1.5,
          borderDash: [6, 6],
          tension: 0.35,
        },
        {
          label: "Kịch bản thấp",
          data:
            forecastData?.dailyForecasts.map((item) => item.totalLowerAmount) ??
            [],
          borderColor: "#6F8F72",
          backgroundColor: "transparent",
          pointRadius: 0,
          borderWidth: 1.5,
          borderDash: [6, 6],
          tension: 0.35,
        },
      ],
    }),
    [forecastData],
  );

  const getRiskMeta = (riskLevel?: ForecastRiskLevel) => {
    switch (riskLevel) {
      case ForecastRiskLevel.Critical:
        return {
          label: "Rủi ro cao",
          Icon: ShieldAlert,
          badge:
            "bg-[#C86B3C]/18 text-[#9F4D2E] dark:text-[#F2A27B] border-[#C86B3C]/35",
          panel:
            "bg-[#3F2B24] dark:bg-[#3F2B24] border-[#C86B3C]/50 text-[#FFF4D8]",
          accent: "text-[#F2A27B]",
        };

      case ForecastRiskLevel.Warning:
        return {
          label: "Cần theo dõi",
          Icon: AlertTriangle,
          badge:
            "bg-[#D6B56D]/22 text-[#8B6923] dark:text-[#E7C87D] border-[#D6B56D]/45",
          panel:
            "bg-[#263B2B] dark:bg-[#263B2B] border-[#D6B56D]/45 text-[#F4E7C5]",
          accent: "text-[#D6B56D]",
        };

      default:
        return {
          label: "An toàn",
          Icon: CheckCircle2,
          badge:
            "bg-[#6F8F72]/16 text-[#4F7053] dark:text-[#9BC29F] border-[#6F8F72]/35",
          panel:
            "bg-[#263B2B] dark:bg-[#263B2B] border-[#6F8F72]/45 text-[#F4E7C5]",
          accent: "text-[#9BC29F]",
        };
    }
  };

  const riskMeta = getRiskMeta(forecastData?.riskLevel);

  const sortedRecommendations = useMemo(
    () =>
      [...(forecastData?.recommendations ?? [])].sort(
        (first, second) =>
          second.recommendedReductionAmount - first.recommendedReductionAmount,
      ),
    [forecastData],
  );

  const plannedExpenses = useMemo(
    () =>
      [...(forecastData?.plannedExpenses ?? [])].sort((first, second) =>
        first.date.localeCompare(second.date),
      ),
    [forecastData],
  );

  const getPriorityLabel = (priority: SpendingPriority) => {
    switch (priority) {
      case SpendingPriority.Discretionary:
        return "Có thể cắt giảm";
      case SpendingPriority.Flexible:
        return "Linh hoạt";
      case SpendingPriority.Essential:
        return "Thiết yếu";
      case SpendingPriority.Mandatory:
        return "Bắt buộc";
      default:
        return "Chưa xác định";
    }
  };

  const getAmountPrefix = (type: TransactionTypeValue) => {
    if (type === TransactionType.Income || type === TransactionType.Borrow) {
      return "+";
    }

    if (type === TransactionType.Transfer) return "";

    return "-";
  };

  const getAmountColor = (type: TransactionTypeValue) => {
    if (type === TransactionType.Income || type === TransactionType.Borrow) {
      return "text-[#6F8F72]";
    }

    if (type === TransactionType.Transfer) return "text-[#5F8A8B]";

    return "text-[#C86B3C]";
  };

  const getTransactionIcon = (item: RecentTransaction) => {
    if (item.type === TransactionType.Transfer) return "ArrowLeftRight";
    if (item.type === TransactionType.Borrow) return "HandCoins";
    if (item.type === TransactionType.Lend) return "HandHeart";
    if (item.type === TransactionType.Income) return "TrendingUp";

    return item.categoryIcon || "Tag";
  };

  const getTransactionIconBoxClass = (item: RecentTransaction) => {
    switch (item.type) {
      case TransactionType.Income:
        return "bg-[#6F8F72]/15 text-[#6F8F72] dark:bg-[#6F8F72]/25";
      case TransactionType.Expense:
        return "bg-[#C86B3C]/14 text-[#C86B3C] dark:bg-[#C86B3C]/22";
      case TransactionType.Transfer:
        return "bg-[#5F8A8B]/14 text-[#5F8A8B] dark:bg-[#5F8A8B]/24";
      case TransactionType.Borrow:
        return "bg-[#D6B56D]/22 text-[#9F7A2F] dark:bg-[#D6B56D]/20 dark:text-[#D6B56D]";
      case TransactionType.Lend:
        return "bg-[#C86B3C]/14 text-[#C86B3C] dark:bg-[#C86B3C]/22";
      default:
        return "bg-[#F4E7C5]/70 text-[#7A6F45] dark:bg-[#F4E7C5]/10";
    }
  };

  const getTransactionTitle = (item: RecentTransaction) => {
    if (item.note && item.note.trim() && item.note !== "0") return item.note;

    return item.categoryName || item.type;
  };

  const getRangeLabel = (range: "week" | "month") => {
    if (range === "week") return t.dashboard.week || "Week";

    return t.dashboard.month || "Month";
  };

  const getTypeLabel = (item: RecentTransaction) => {
    switch (item.type) {
      case TransactionType.Transfer:
        return t.common.transfer;
      case TransactionType.Borrow:
        return t.common.borrow;
      case TransactionType.Lend:
        return t.common.lend;
      case TransactionType.Income:
        return t.common.income;
      case TransactionType.Expense:
        return t.common.expense;
      default:
        return item.categoryName || String(item.type);
    }
  };

  if (pageLoading) return <LayoutSkeleton />;

  return (
    <Layout>
      <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
        <div className="space-y-5">
          {/* Stat cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title={t.dashboard.balance}
              value={formatMoney(balance, currency)}
              icon={<Wallet size={22} />}
              tone="dark"
              variant="solid"
              size="md"
            />

            <StatCard
              title={t.dashboard.totalIncome}
              value={formatMoney(totalIncome, currency)}
              icon={<TrendingUp size={22} />}
              tone="green"
              size="md"
            />

            <StatCard
              title={t.dashboard.totalExpense}
              value={formatMoney(totalExpense, currency)}
              icon={<TrendingDown size={22} />}
              tone="orange"
              size="md"
            />

            <StatCard
              title={t.dashboard.transactions}
              value={transactionCount}
              icon={<Receipt size={22} />}
              tone="gold"
              size="md"
            />
          </div>

          {/* Forecast overview */}
          <section
            className={`relative overflow-hidden rounded-[2rem] border p-5 shadow-[0_24px_70px_rgba(38,59,43,0.18)] sm:p-6 ${riskMeta.panel}`}
          >
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#D6B56D]/16 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 -left-20 h-72 w-72 rounded-full bg-[#C86B3C]/14 blur-3xl" />

            {forecastLoading ? (
              <div className="relative z-10 grid min-h-[360px] grid-cols-1 gap-5 xl:grid-cols-[.72fr_1.28fr]">
                <div className="space-y-4">
                  <div className="h-7 w-44 animate-pulse rounded-xl bg-[#FFF4D8]/12" />
                  <div className="h-12 w-64 animate-pulse rounded-2xl bg-[#FFF4D8]/12" />
                  <div className="h-5 w-full max-w-md animate-pulse rounded-xl bg-[#FFF4D8]/10" />
                  <div className="grid grid-cols-2 gap-3 pt-4">
                    <div className="h-24 animate-pulse rounded-2xl bg-[#FFF4D8]/10" />
                    <div className="h-24 animate-pulse rounded-2xl bg-[#FFF4D8]/10" />
                  </div>
                </div>

                <div className="min-h-[300px] animate-pulse rounded-[1.5rem] bg-[#FFF4D8]/10" />
              </div>
            ) : forecastError || !forecastData ? (
              <div className="relative z-10 flex min-h-[280px] flex-col items-center justify-center text-center">
                <ShieldAlert size={38} className="text-[#F2A27B]" />

                <h2 className="mt-4 text-xl font-black">
                  Chưa tải được dự báo
                </h2>

                <p className="mt-2 max-w-lg text-sm font-semibold text-[#F4E7C5]/70">
                  {forecastError ||
                    "Dữ liệu dự báo hiện chưa sẵn sàng. Hãy thử lại sau."}
                </p>

                <button
                  type="button"
                  onClick={() => void fetchForecast()}
                  className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#FFF4D8] px-4 py-2.5 text-xs font-black text-[#263B2B] transition-transform active:scale-[0.98]"
                >
                  <RefreshCw size={15} />
                  Thử lại
                </button>
              </div>
            ) : (
              <div className="relative z-10 grid grid-cols-1 gap-6 xl:grid-cols-[.72fr_1.28fr]">
                <div className="flex flex-col justify-between">
                  <div>
                    {/* <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] ${riskMeta.badge}`}
                      >
                        <riskMeta.Icon size={14} />
                        {riskMeta.label}
                      </span>

                      <span className="inline-flex items-center gap-2 rounded-full border border-[#FFF4D8]/15 bg-[#FFF4D8]/8 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[#F4E7C5]/75">
                        <BrainCircuit size={14} />
                        {forecastData.model.modelUsed}
                      </span>
                    </div> */}

                    <p
                      className={`mt-5 text-[10px] font-black uppercase tracking-[0.24em] ${riskMeta.accent}`}
                    >
                      Dự báo chi tiêu 7 ngày tới
                    </p>

                    <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                      {formatMoney(forecastTotal, forecastCurrency)}
                    </h2>

                    <p className="mt-2 text-sm font-semibold text-[#F4E7C5]/72">
                      Khoảng dự kiến{" "}
                      {formatMoney(forecastLowerTotal, forecastCurrency)} –{" "}
                      {formatMoney(forecastUpperTotal, forecastCurrency)}
                    </p>

                    <p className="mt-5 max-w-xl text-sm font-semibold leading-6 text-[#F4E7C5]/78">
                      {forecastData.riskSummary}
                    </p>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-[1.4rem] border border-[#FFF4D8]/12 bg-[#FFF4D8]/8 p-4">
                      <div className="flex items-center gap-2 text-[#D6B56D]">
                        <Gauge size={17} />
                        <p className="text-[10px] font-black uppercase tracking-widest">
                          Số dư sau dự báo
                        </p>
                      </div>

                      <p className="mt-2 text-xl font-black">
                        {formatMoney(
                          forecastData.balance.projectedBalance,
                          forecastCurrency,
                        )}
                      </p>

                      <p className="mt-1 text-xs font-semibold text-[#F4E7C5]/58">
                        Kịch bản cao còn{" "}
                        {formatMoney(
                          forecastData.balance.projectedWorstCaseBalance,
                          forecastCurrency,
                        )}
                      </p>
                    </div>

                    <div className="rounded-[1.4rem] border border-[#FFF4D8]/12 bg-[#FFF4D8]/8 p-4">
                      <div className="flex items-center gap-2 text-[#9BC29F]">
                        <CalendarClock size={17} />
                        <p className="text-[10px] font-black uppercase tracking-widest">
                          Khoản đã biết
                        </p>
                      </div>

                      <p className="mt-2 text-xl font-black">
                        {formatMoney(
                          forecastData.balance.knownPlannedAmount,
                          forecastCurrency,
                        )}
                      </p>

                      <p className="mt-1 text-xs font-semibold text-[#F4E7C5]/58">
                        {plannedExpenses.length} khoản định kỳ sắp tới
                      </p>
                    </div>
                  </div>
                </div>

                <div className="min-h-[320px] rounded-[1.6rem] border border-[#FFF4D8]/12 bg-[#FFF9E8]/95 p-4 dark:bg-[#FFF9E8]/95">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#6F8F72]">
                        Xu hướng dự báo
                      </p>
                      <h3 className="mt-1 text-base font-black text-[#263B2B]">
                        Chi tiêu từng ngày
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => void fetchForecast()}
                      disabled={forecastLoading}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#D6B56D]/35 bg-[#F4E7C5]/70 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-[#7A6F45] transition-colors hover:bg-[#F4E7C5] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <RefreshCw size={13} />
                      Làm mới
                    </button>
                  </div>

                  <div className="h-[255px]">
                    <Line
                      data={forecastLineData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: {
                          mode: "index",
                          intersect: false,
                        },
                        plugins: {
                          legend: {
                            display: true,
                            position: "bottom",
                            labels: {
                              color: "#7A6F45",
                              usePointStyle: true,
                              boxWidth: 7,
                              font: {
                                size: 10,
                                weight: "bold",
                              },
                            },
                          },
                          tooltip: {
                            backgroundColor: "#263B2B",
                            titleColor: "#F4E7C5",
                            bodyColor: "#FFF4D8",
                            borderColor: "#D6B56D",
                            borderWidth: 1,
                            padding: 12,
                            cornerRadius: 14,
                            callbacks: {
                              label: (context) =>
                                `${context.dataset.label}: ${formatMoney(
                                  Number(context.parsed.y || 0),
                                  forecastCurrency,
                                )}`,
                            },
                          },
                        },
                        scales: {
                          x: {
                            grid: { display: false },
                            border: { display: false },
                            ticks: {
                              color: "#7A6F45",
                              font: { size: 10, weight: "bold" },
                            },
                          },
                          y: {
                            beginAtZero: true,
                            grid: { color: "rgba(111,143,114,0.12)" },
                            border: { display: false },
                            ticks: {
                              color: "#7A6F45",
                              font: { size: 10, weight: "bold" },
                              callback: (value) => {
                                const numericValue = Number(value);

                                if (Math.abs(numericValue) >= 1_000_000) {
                                  return `${(numericValue / 1_000_000).toFixed(
                                    1,
                                  )}M`;
                                }

                                if (Math.abs(numericValue) >= 1_000) {
                                  return `${(numericValue / 1_000).toFixed(
                                    0,
                                  )}K`;
                                }

                                return numericValue.toLocaleString("vi-VN");
                              },
                            },
                          },
                        },
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Recommendations and planned expenses */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_.85fr]">
            <section className="relative overflow-hidden rounded-[2rem] border border-[#D6B56D]/40 bg-[#FFF9E8]/90 shadow-[0_18px_45px_rgba(38,59,43,0.08)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70">
              <div className="flex items-center justify-between gap-3 border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D6B56D]/20 text-[#9F7A2F] dark:text-[#D6B56D]">
                    <Lightbulb size={19} />
                  </div>

                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6F8F72] dark:text-[#D6B56D]">
                      Gợi ý từ hệ thống
                    </p>
                    <h3 className="mt-0.5 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                      Khuyến nghị điều chỉnh
                    </h3>
                  </div>
                </div>

                {forecastData && forecastData.requiredReductionAmount > 0 && (
                  <div className="text-right">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#7A6F45] dark:text-[#F4E7C5]/55">
                      Nên giảm
                    </p>
                    <p className="text-sm font-black text-[#C86B3C]">
                      {formatMoney(
                        forecastData.recommendedReductionAmount,
                        forecastCurrency,
                      )}
                    </p>
                  </div>
                )}
              </div>

              {forecastLoading ? (
                <div className="space-y-3 p-5">
                  {[1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-24 animate-pulse rounded-2xl bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10"
                    />
                  ))}
                </div>
              ) : sortedRecommendations.length > 0 ? (
                <div className="divide-y divide-[#D6B56D]/25 dark:divide-[#F4E7C5]/10">
                  {sortedRecommendations.map((item: ForecastRecommendation) => (
                    <div
                      key={item.categoryId}
                      className="px-5 py-4 transition-colors hover:bg-[#F4E7C5]/45 dark:hover:bg-[#F4E7C5]/8"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                              {item.categoryName}
                            </p>

                            <span className="rounded-full bg-[#C86B3C]/12 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#C86B3C]">
                              {getPriorityLabel(item.spendingPriority)}
                            </span>
                          </div>

                          <p className="mt-1 text-xs font-semibold leading-5 text-[#7A6F45] dark:text-[#F4E7C5]/60">
                            {item.reason}
                          </p>
                        </div>

                        <div className="shrink-0 text-left sm:text-right">
                          <p className="text-base font-black text-[#C86B3C]">
                            {formatMoney(
                              item.recommendedReductionAmount,
                              forecastCurrency,
                            )}
                          </p>

                          <p className="text-[10px] font-black uppercase tracking-wider text-[#7A6F45] dark:text-[#F4E7C5]/50">
                            Giảm {item.recommendedReductionPercent}%
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#F4E7C5] dark:bg-[#F4E7C5]/10">
                        <div
                          className="h-full rounded-full bg-[#C86B3C]"
                          style={{
                            width: `${Math.min(
                              Math.max(item.recommendedReductionPercent, 0),
                              100,
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex min-h-[210px] flex-col items-center justify-center p-8 text-center">
                  <CheckCircle2 size={32} className="text-[#6F8F72]" />

                  <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Chưa cần điều chỉnh chi tiêu
                  </p>

                  <p className="mt-1 max-w-md text-xs font-semibold leading-5 text-[#7A6F45] dark:text-[#F4E7C5]/60">
                    Ngân sách và số dư dự kiến vẫn nằm trong vùng an toàn.
                  </p>
                </div>
              )}
            </section>

            <section className="relative overflow-hidden rounded-[2rem] border border-[#D6B56D]/40 bg-[#FFF9E8]/90 shadow-[0_18px_45px_rgba(38,59,43,0.08)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70">
              <div className="flex items-center gap-3 border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5F8A8B]/14 text-[#5F8A8B]">
                  <CalendarClock size={19} />
                </div>

                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6F8F72] dark:text-[#D6B56D]">
                    7 ngày tới
                  </p>
                  <h3 className="mt-0.5 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Khoản chi định kỳ
                  </h3>
                </div>
              </div>

              {forecastLoading ? (
                <div className="space-y-3 p-5">
                  {[1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-20 animate-pulse rounded-2xl bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10"
                    />
                  ))}
                </div>
              ) : plannedExpenses.length > 0 ? (
                <div className="divide-y divide-[#D6B56D]/25 dark:divide-[#F4E7C5]/10">
                  {plannedExpenses.map((item: PlannedExpense) => (
                    <div
                      key={`${item.recurringTransactionId}-${item.date}`}
                      className="flex items-center justify-between gap-4 px-5 py-4"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#F4E7C5]/80 text-[#263B2B] dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]">
                          <span className="text-[9px] font-black uppercase text-[#C86B3C]">
                            {formatFullDate(item.date).split(",")[0]}
                          </span>
                          <span className="text-xs font-black">
                            {formatDate(item.date)}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                            {item.name}
                          </p>

                          <p className="truncate text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/58">
                            {item.categoryName} • {item.accountName}
                          </p>
                        </div>
                      </div>

                      <p className="shrink-0 text-sm font-black text-[#C86B3C]">
                        {formatMoney(
                          item.amount,
                          item.currency || forecastCurrency,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex min-h-[210px] flex-col items-center justify-center p-8 text-center">
                  <CalendarClock size={30} className="text-[#5F8A8B]" />

                  <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Không có khoản định kỳ sắp tới
                  </p>

                  <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                    7 ngày tới chưa ghi nhận khoản cố định nào.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Historical charts */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_.55fr]">
            <section className="relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-[#D6B56D]/40 bg-[#FFF9E8]/90 p-5 shadow-[0_18px_45px_rgba(38,59,43,0.08)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70">
              <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#6F8F72]/12 blur-3xl" />

              <div className="relative z-10 mb-5 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6F8F72] dark:text-[#D6B56D]">
                    Lịch sử
                  </p>
                  <h3 className="mt-1 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Biến động số dư
                  </h3>
                </div>

                <div className="flex rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/70 p-1 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10">
                  {rangeOptions.map((range) => (
                    <button
                      key={range}
                      onClick={() => setTimeLineRange(range)}
                      className={`rounded-xl px-4 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                        timeLineRange === range
                          ? "bg-[#263B2B] text-[#F4E7C5] shadow-sm dark:bg-[#F4E7C5] dark:text-[#263B2B]"
                          : "text-[#6F8F72] hover:text-[#C86B3C] dark:text-[#F4E7C5]/70 dark:hover:text-[#F4E7C5]"
                      }`}
                    >
                      {getRangeLabel(range)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative z-10 min-h-[280px] flex-1">
                {balanceChartLoading ? (
                  <div className="flex h-full items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#D6B56D]/40 border-t-[#C86B3C]" />
                  </div>
                ) : chartData?.labels?.length ? (
                  <div className="h-full">
                    <Line
                      key={timeLineRange}
                      data={dynamicLineData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            enabled: true,
                            backgroundColor: "#263B2B",
                            titleColor: "#F4E7C5",
                            bodyColor: "#FFF4D8",
                            borderColor: "#D6B56D",
                            borderWidth: 1,
                            padding: 12,
                            cornerRadius: 14,
                            callbacks: {
                              label: (context) =>
                                `${context.dataset.label}: ${formatMoney(
                                  Number(context.parsed.y || 0),
                                  currency,
                                )}`,
                            },
                          },
                        },
                        interaction: {
                          mode: "index",
                          intersect: false,
                        },
                        scales: {
                          x: {
                            grid: { display: false },
                            border: { display: false },
                            ticks: {
                              color: "#7A6F45",
                              font: { size: 10, weight: "bold" },
                            },
                          },
                          y: {
                            grid: { color: "rgba(111,143,114,0.12)" },
                            border: { display: false },
                            ticks: {
                              color: "#7A6F45",
                              font: {
                                size: 10,
                                weight: "bold",
                              },
                              callback: (value) => {
                                const numericValue = Number(value);

                                if (Math.abs(numericValue) >= 1_000_000_000) {
                                  return `${(
                                    numericValue / 1_000_000_000
                                  ).toFixed(1)}B`;
                                }

                                if (Math.abs(numericValue) >= 1_000_000) {
                                  return `${(numericValue / 1_000_000).toFixed(
                                    1,
                                  )}M`;
                                }

                                if (Math.abs(numericValue) >= 1_000) {
                                  return `${(numericValue / 1_000).toFixed(
                                    0,
                                  )}K`;
                                }

                                return numericValue.toLocaleString("vi-VN");
                              },
                            },
                          },
                        },
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/55 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10">
                    <Wallet size={30} className="text-[#6F8F72]" />

                    <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                      Chưa có dữ liệu số dư
                    </p>

                    <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                      Hãy thêm giao dịch để theo dõi biến động số dư.
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section className="relative overflow-hidden rounded-[2rem] border border-[#D6B56D]/40 bg-[#FFF9E8]/90 p-5 shadow-[0_18px_45px_rgba(38,59,43,0.08)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70">
              <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-[#D6B56D]/14 blur-3xl" />

              <div className="relative z-10 mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#6F8F72] dark:text-[#D6B56D]">
                    Phân bổ
                  </p>
                  <h3 className="mt-1 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Chi tiêu theo danh mục
                  </h3>
                </div>

                <div className="flex rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/70 p-1 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10">
                  {rangeOptions.map((range) => (
                    <button
                      key={range}
                      onClick={() => setCategoryRange(range)}
                      className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                        categoryRange === range
                          ? "bg-[#263B2B] text-[#F4E7C5] shadow-sm dark:bg-[#F4E7C5] dark:text-[#263B2B]"
                          : "text-[#6F8F72] hover:text-[#C86B3C] dark:text-[#F4E7C5]/70 dark:hover:text-[#F4E7C5]"
                      }`}
                    >
                      {getRangeLabel(range)}
                    </button>
                  ))}
                </div>
              </div>

              {categoryLoading ? (
                <div className="flex h-[260px] items-center justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#D6B56D]/40 border-t-[#C86B3C]" />
                </div>
              ) : topCategories.length > 0 ? (
                <div className="relative z-10 grid grid-cols-1 gap-4">
                  <div className="flex h-[160px] items-center justify-center">
                    <Doughnut
                      key={categoryRange}
                      data={doughnutData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout: "68%",
                        plugins: {
                          legend: { display: false },
                          tooltip: {
                            backgroundColor: "#263B2B",
                            titleColor: "#F4E7C5",
                            bodyColor: "#FFF4D8",
                            borderColor: "#D6B56D",
                            borderWidth: 1,
                            padding: 12,
                            cornerRadius: 14,
                            callbacks: {
                              label: (context) =>
                                `${context.label}: ${formatMoney(
                                  Number(context.parsed || 0),
                                  currency,
                                )}`,
                            },
                          },
                        },
                      }}
                    />
                  </div>

                  <div className="space-y-3">
                    {topCategories.map((item) => (
                      <div key={item.label}>
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />

                            <p className="truncate text-xs font-black text-[#263B2B] dark:text-[#F4E7C5]">
                              {item.label}
                            </p>
                          </div>

                          <p className="shrink-0 text-xs font-black text-[#C86B3C]">
                            {item.percent}%
                          </p>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-[#F4E7C5]/80 dark:bg-[#F4E7C5]/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(item.percent, 100)}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="relative z-10 flex h-[260px] flex-col items-center justify-center rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/55 text-center dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10">
                  <Tags size={28} className="text-[#C86B3C]" />

                  <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Chưa có dữ liệu danh mục
                  </p>

                  <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                    Hãy thêm giao dịch để xem phân bổ chi tiêu.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Recent transactions */}
          <section className="relative overflow-hidden rounded-[2rem] border border-[#D6B56D]/40 bg-[#FFF9E8]/90 shadow-[0_18px_45px_rgba(38,59,43,0.08)] dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/70">
            <div className="flex items-center justify-between gap-3 border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
              <h3 className="mt-1 text-base font-black text-[#263B2B] dark:text-[#F4E7C5]">
                Giao dịch gần đây
              </h3>

              <button
                onClick={() => navigate("/history")}
                className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#C86B3C] hover:text-[#9F4D2E]"
              >
                Xem tất cả
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[#D6B56D]/25 dark:divide-[#F4E7C5]/10 xl:grid-cols-2 xl:divide-x xl:divide-y-0">
              {recentTransactions.length > 0 ? (
                recentTransactions.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    onClick={() => navigate("/history")}
                    className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3 transition-colors hover:bg-[#F4E7C5]/55 dark:hover:bg-[#F4E7C5]/10"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${getTransactionIconBoxClass(
                          item,
                        )}`}
                      >
                        <DynamicIcon
                          name={getTransactionIcon(item)}
                          size={18}
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                          {getTransactionTitle(item)}
                        </p>

                        <p className="truncate text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                          {getTypeLabel(item)}
                          {item.transactionDate
                            ? ` • ${new Date(
                                item.transactionDate,
                              ).toLocaleDateString("vi-VN")}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <p
                      className={`shrink-0 text-sm font-black ${getAmountColor(
                        item.type,
                      )}`}
                    >
                      {getAmountPrefix(item.type)}
                      {formatMoney(item.amount, item.currency || currency)}
                    </p>
                  </div>
                ))
              ) : (
                <div className="col-span-2 p-10 text-center">
                  <Receipt size={28} className="mx-auto text-[#C86B3C]" />

                  <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                    Chưa có giao dịch gần đây
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Small model note */}
          {/* {forecastData && (
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-[#D6B56D]/25 bg-[#F4E7C5]/45 px-4 py-3 text-[10px] font-bold text-[#7A6F45] dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5 dark:text-[#F4E7C5]/45 sm:flex-row sm:items-center">
              <span className="inline-flex items-center gap-2">
                <Sparkles size={13} />
                Dự báo dùng {forecastData.model.modelUsed}; dữ liệu lịch sử{" "}
                {forecastData.model.historyDayCount} ngày.
              </span>

              <span>
                Cập nhật:{" "}
                {new Date(forecastData.generatedAt).toLocaleString("vi-VN")}
                {forecastData.model.mlCacheHit ? " • từ bộ nhớ đệm" : ""}
              </span>
            </div>
          )} */}
        </div>
      </div>
    </Layout>
  );
}
