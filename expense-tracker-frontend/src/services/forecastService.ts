import API from "./api";

export const ForecastRiskLevel = {
  Safe: 1,
  Warning: 2,
  Critical: 3,
} as const;

export type ForecastRiskLevel =
  (typeof ForecastRiskLevel)[keyof typeof ForecastRiskLevel];

export const SpendingPriority = {
  Mandatory: 1,
  Essential: 2,
  Flexible: 3,
  Discretionary: 4,
} as const;

export type SpendingPriority =
  (typeof SpendingPriority)[keyof typeof SpendingPriority];

export type ForecastModelSummary = {
  modelUsed: string;
  selectionReason: string;
  historyDayCount: number;
  nonZeroDayCount: number;
  clippedOutlierCount: number;
  outlierUpperBound?: number | null;
  validationDays: number;
  baselineMae?: number | null;
  baselineWape?: number | null;
  prophetMae?: number | null;
  prophetWape?: number | null;
  mlCacheHit: boolean;
};

export type ForecastBalanceRisk = {
  /** false: chưa có tài khoản, các số dư bên dưới không có ý nghĩa. */
  hasAccounts: boolean;
  currentBalance: number;
  safetyBufferAmount: number;

  forecastVariableAmount: number;
  forecastVariableLowerAmount: number;
  forecastVariableUpperAmount: number;

  knownPlannedAmount: number;

  projectedBalance: number;
  projectedBestCaseBalance: number;
  projectedWorstCaseBalance: number;

  centralShortageAmount: number;
  worstCaseShortageAmount: number;
};

export type ForecastDailyOverview = {
  date: string;

  variableAmount: number;
  variableLowerAmount: number;
  variableUpperAmount: number;

  knownPlannedAmount: number;

  totalAmount: number;
  totalLowerAmount: number;
  totalUpperAmount: number;
};

export type CategoryBudgetPeriodRisk = {
  periodStart: string;
  budgetAmount: number;
  actualSpentAmount: number;
  projectedVariableAmount: number;
  projectedVariableUpperAmount: number;
  knownPlannedAmount: number;
  projectedPeriodTotal: number;
  projectedUpperPeriodTotal: number;
  overBudgetAmount: number;
  upperOverBudgetAmount: number;
};

export type CategoryForecastRisk = {
  categoryId: number;
  categoryName: string;
  spendingPriority: SpendingPriority;

  recentSpendingAmount: number;
  recentSpendingShare: number;

  projectedVariableAmount: number;
  projectedVariableUpperAmount: number;
  knownPlannedAmount: number;
  projectedTotalAmount: number;

  hasBudget: boolean;
  budgetAmount: number;
  actualSpentInBudgetPeriods: number;

  projectedOverBudgetAmount: number;
  projectedUpperOverBudgetAmount: number;

  budgetPeriods: CategoryBudgetPeriodRisk[];
};

export type ForecastRecommendation = {
  categoryId: number;
  categoryName: string;
  spendingPriority: SpendingPriority;
  recommendationScore: number;
  projectedVariableAmount: number;
  recommendedReductionAmount: number;
  recommendedReductionPercent: number;
  reason: string;
};

export type PlannedExpense = {
  /** Bằng 0 nếu là kỳ trả nợ. */
  recurringTransactionId: number;
  loanId?: number | null;
  loanPeriod?: number | null;
  name: string;
  date: string;
  amount: number;
  currency: string;

  categoryId: number;
  categoryName: string;

  accountId?: number | null;
  accountName?: string | null;
};

export type ForecastOverview = {
  userId: number;
  currency: string;
  generatedAt: string;

  riskLevel: ForecastRiskLevel;
  riskSummary: string;

  model: ForecastModelSummary;
  balance: ForecastBalanceRisk;

  dailyForecasts: ForecastDailyOverview[];
  categories: CategoryForecastRisk[];
  recommendations: ForecastRecommendation[];
  plannedExpenses?: PlannedExpense[];

  requiredReductionAmount: number;
  recommendedReductionAmount: number;
  uncoveredReductionAmount: number;
};

export type ForecastOverviewParams = {
  historyDays?: number;
  forecastDays?: number;
  categoryLookbackDays?: number;
  safetyBufferPercent?: number;
  includeTodayInTraining?: boolean;
};

export const getForecastOverview = async (
  currency: string,
  params: ForecastOverviewParams = {},
): Promise<ForecastOverview> => {
  const response = await API.get<ForecastOverview>("/forecast/overview", {
    params: {
      currency,
      historyDays: params.historyDays ?? 90,
      forecastDays: params.forecastDays ?? 7,
      categoryLookbackDays: params.categoryLookbackDays ?? 28,
      safetyBufferPercent: params.safetyBufferPercent ?? 10,
      includeTodayInTraining: params.includeTodayInTraining ?? false,
    },
  });

  return response.data;
};
