export interface ForecastSurvey {
  currency: string;
  monthlyVariableBudget: number;
  weekendMultiplier: number;
  activeSpendingDaysPerWeek: number;
  isCompleted: boolean;
  surveyCompletedAt: string | null;
  updatedAt: string | null;
}

export interface SaveForecastSurveyPayload {
  currency: string;
  monthlyVariableBudget: number;
  weekendMultiplier: number;
  activeSpendingDaysPerWeek: number;
}
