import {
  type InterestUnit as InterestUnitValue,
  type DurationUnit as DurationUnitValue,
  type ReminderFrequency as ReminderFrequencyValue,
  ForecastTreatment as ForecastTreatmentValue,
  TransactionType,
} from "./enum";

export interface LoanDetailDto {
  id: number;
  counterPartyName: string;
  principalAmount: number;
  remainingPrincipalAmount: number;
  interestRate: number;
  interestUnit: InterestUnitValue;
  duration?: number;
  durationUnit?: DurationUnitValue;
  reminderFrequency?: ReminderFrequencyValue;
  startDate: string;
  dueDate?: string | null;
  isCompleted: boolean;
  currency?: string;
  isLending?: boolean;
}
export interface TransactionImageDetail {
  imageUrl: string;
}

export interface LoanTransactionDetail {
  id?: number;

  counterPartyName?: string | null;
  counterPartyType?: number | string | null;

  principalAmount?: number | null;
  remainingPrincipalAmount?: number | null;

  interestRate?: number | null;

  startDate?: string | null;
  dueDate?: string | null;

  isLending?: boolean | null;
  status?: number | string | null;
  repaymentMethod?: number | string | null;
}

export interface TransactionDetailType {
  id: number;

  amount: number;
  currency: string;
  type: TransactionType;

  transactionDate: string;
  note?: string | null;

  categoryId?: number | null;
  userCategoryId?: number | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;

  fromAccountId?: number | null;
  toAccountId?: number | null;
  accountName?: string | null;

  imageUrls?: string[];
  transactionImages?: TransactionImageDetail[];

  loan?: LoanTransactionDetail | null;
  forecastTreatment?: ForecastTreatmentValue | null;
}
