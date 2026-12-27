import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";

import SummaryStrip from "../../components/Base/SummaryStrip";
import BalanceForecastCard from "../../components/Dashboard/BalanceForecastCard";
import BalanceHistoryCard from "../../components/Dashboard/BalanceHistoryCard";
import CategorySpendingCard from "../../components/Dashboard/CategorySpendingCard";
import ForecastPanel from "../../components/Dashboard/ForecastPanel";
import PlannedExpensesCard from "../../components/Dashboard/PlannedExpensesCard";
import QuickAdd from "../../components/Dashboard/QuickAdd";
import RecentTransactionsCard, {
  type RecentTransaction,
} from "../../components/Dashboard/RecentTransactionsCard";
import RecommendationsCard from "../../components/Dashboard/RecommendationsCard";
import type { ChartRange } from "../../components/Dashboard/dashboardHelpers";
import { useSettings } from "../../context/SettingsContext";
import { useTranslation } from "../../hook/useTranslation";
import { getCategoriesChart, getChart } from "../../services/analyticsService";
import { getDashboard } from "../../services/dashboardService";
import {
  getForecastOverview,
  type ForecastOverview,
} from "../../services/forecastService";
import { getTransactions } from "../../services/transactionsService";
import { formatMoney } from "../../utils/formatMoney";
import Layout from "../Layout";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Filler,
);

type MonthSummary = {
  balance?: number;
  totalIncome?: number;
  totalExpense?: number;
};

export default function Dashboard() {
  const { t } = useTranslation();
  const { currency } = useSettings();

  const [balanceRange, setBalanceRange] = useState<ChartRange>("week");
  const [categoryRange, setCategoryRange] = useState<ChartRange>("week");

  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [recent, setRecent] = useState<RecentTransaction[]>([]);
  const [balanceChart, setBalanceChart] = useState<{
    labels: string[];
    balances: number[];
  } | null>(null);
  const [categoryChart, setCategoryChart] = useState<{
    labels: string[];
    values: number[];
  } | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [categoryLoading, setCategoryLoading] = useState(true);

  const [forecast, setForecast] = useState<ForecastOverview | null>(null);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const [dashboard, transactions] = await Promise.all([
        getDashboard(currency),
        // 30 giao dịch: đủ để xếp danh mục hay dùng; danh sách chỉ hiện vài dòng đầu.
        getTransactions({ page: 1, pageSize: 30 }),
      ]);
      setSummary(dashboard);
      setRecent(transactions?.items || []);
    } catch (error) {
      console.error("Dashboard load error:", error);
    }
  }, [currency]);

  const loadForecast = useCallback(async () => {
    try {
      setForecastLoading(true);
      setForecastError(null);
      setForecast(await getForecastOverview(currency));
    } catch (error) {
      console.error("Forecast load error:", error);
      setForecast(null);
      setForecastError(t.dashboard.forecastError);
    } finally {
      setForecastLoading(false);
    }
  }, [currency, t]);

  const loadBalanceChart = useCallback(async () => {
    try {
      setBalanceLoading(true);
      setBalanceChart(await getChart(currency, balanceRange));
    } catch (error) {
      console.error("Balance chart load error:", error);
      setBalanceChart(null);
    } finally {
      setBalanceLoading(false);
    }
  }, [currency, balanceRange]);

  const loadCategoryChart = useCallback(async () => {
    try {
      setCategoryLoading(true);
      setCategoryChart(await getCategoriesChart(currency, categoryRange));
    } catch (error) {
      console.error("Category chart load error:", error);
      setCategoryChart(null);
    } finally {
      setCategoryLoading(false);
    }
  }, [currency, categoryRange]);

  useEffect(() => void loadSummary(), [loadSummary]);
  useEffect(() => void loadForecast(), [loadForecast]);
  useEffect(() => void loadBalanceChart(), [loadBalanceChart]);
  useEffect(() => void loadCategoryChart(), [loadCategoryChart]);

  // Tăng để thẻ dự báo số dư tự tải lại sau khi vừa ghi giao dịch.
  const [balanceForecastKey, setBalanceForecastKey] = useState(0);

  const refreshAll = () => {
    setBalanceForecastKey((key) => key + 1);
    void loadSummary();
    void loadForecast();
    void loadBalanceChart();
    void loadCategoryChart();
  };

  const recentCategoryNames = useMemo(
    () => recent.flatMap((item) => item.categoryName ?? []),
    [recent],
  );

  const recommendations = useMemo(
    () =>
      [...(forecast?.recommendations ?? [])].sort(
        (first, second) =>
          second.recommendedReductionAmount - first.recommendedReductionAmount,
      ),
    [forecast],
  );

  const plannedExpenses = useMemo(
    () =>
      [...(forecast?.plannedExpenses ?? [])].sort((first, second) =>
        first.date.localeCompare(second.date),
      ),
    [forecast],
  );

  const forecastCurrency = forecast?.currency ?? currency;
  const getRangeLabel = (range: ChartRange) =>
    range === "week" ? t.dashboard.week : t.dashboard.month;

  const monthFigures = [
    { label: t.dashboard.monthExpense, value: summary?.totalExpense },
    { label: t.dashboard.monthIncome, value: summary?.totalIncome },
    { label: t.dashboard.monthNet, value: summary?.balance },
  ];

  return (
    <Layout>
      <div className="h-full overflow-y-auto pb-6">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <div className="contents lg:block lg:space-y-4">
            <div className="min-w-0 order-1">
              <QuickAdd
                recentCategoryNames={recentCategoryNames}
                onSaved={refreshAll}
              />
            </div>
            <div className="min-w-0 order-3">
              <RecentTransactionsCard transactions={recent} currency={currency} />
            </div>
            <div className="min-w-0 order-5">
              <PlannedExpensesCard
                loading={forecastLoading}
                items={plannedExpenses}
                currency={forecastCurrency}
              />
            </div>
          </div>

          <div className="contents lg:block lg:space-y-4">
            <div className="min-w-0 order-2">
              <ForecastPanel
                forecast={forecast}
                loading={forecastLoading}
                error={forecastError}
                onRefresh={() => void loadForecast()}
              />
            </div>
            <div className="min-w-0 order-4">
              <RecommendationsCard
                loading={forecastLoading}
                forecast={forecast}
                recommendations={recommendations}
                currency={forecastCurrency}
              />
            </div>
            <div className="min-w-0 order-6">
              <BalanceForecastCard
                currency={currency}
                reloadKey={balanceForecastKey}
              />
            </div>
          </div>
        </div>

        <div className="mt-6">
          <SummaryStrip
            items={monthFigures.map((item) => ({
              label: item.label,
              value: formatMoney(Number(item.value || 0), currency),
            }))}
          />
        </div>

        <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <BalanceHistoryCard
            loading={balanceLoading}
            chart={balanceChart}
            currency={currency}
            range={balanceRange}
            onRangeChange={setBalanceRange}
            getRangeLabel={getRangeLabel}
          />
          <CategorySpendingCard
            loading={categoryLoading}
            chart={categoryChart}
            currency={currency}
            range={categoryRange}
            onRangeChange={setCategoryRange}
            getRangeLabel={getRangeLabel}
          />
        </div>
      </div>
    </Layout>
  );
}
