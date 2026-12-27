import type { Account } from "../../types/account";
import type { Category } from "../../types/category";
import type {
  TransactionType as TransactionTypeValue,
  InterestUnit as InterestUnitValue,
  DurationUnit as DurationUnitValue,
  ReminderFrequency as ReminderFrequencyValue,
  LoanCounterPartyType as LoanCounterPartyTypeValue,
  RepaymentMethod as RepaymentMethodValue,
  PrepaymentPolicy as PrepaymentPolicyValue,
  PaymentAllocationStrategy as PaymentAllocationStrategyValue,
  ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";

interface TransactionImageInitialData {
  imageUrl: string;
}

export interface LoanInitialData {
  id?: number;

  counterPartyType?: LoanCounterPartyTypeValue;
  counterPartyName?: string;

  interestRate?: number;
  interestUnit?: InterestUnitValue;

  duration?: number;
  durationUnit?: DurationUnitValue;

  repaymentMethod?: RepaymentMethodValue;
  prepaymentPolicy?: PrepaymentPolicyValue;

  allocationStrategy?: PaymentAllocationStrategyValue | null;

  lateFeeRate?: number | null;
  prepaymentFeeRate?: number | null;
  paymentDayOfMonth?: number | null;

  isInterestAccruedDaily?: boolean;

  isRecurringReminder?: boolean;
  reminderBeforeDays?: number;
  reminderFrequency?: ReminderFrequencyValue;
}

export interface TransactionFormInitialData {
  id?: number;

  amount?: number;
  currency?: string;

  type?: TransactionTypeValue;

  fromAccountId?: number | null;
  toAccountId?: number | null;

  categoryId?: number | null;
  userCategoryId?: number | null;

  transactionDate?: string;
  transactionFromDate?: string;

  note?: string | null;
  forecastTreatment?: ForecastTreatmentValue;
  imageUrls?: string[];
  transactionImages?: TransactionImageInitialData[];

  loan?: LoanInitialData | null;
}

export interface LoanFormPayload {
  counterPartyType: LoanCounterPartyTypeValue;
  counterPartyName: string;
  interestRate: number;
  interestUnit: InterestUnitValue;
  duration: number;
  durationUnit: DurationUnitValue;
  repaymentMethod: RepaymentMethodValue;
  prepaymentPolicy: PrepaymentPolicyValue;
  allocationStrategy?: PaymentAllocationStrategyValue | null;
  lateFeeRate?: number | null;
  prepaymentFeeRate?: number | null;
  paymentDayOfMonth?: number | null;
  isInterestAccruedDaily: boolean;
  isRecurringReminder: boolean;
  reminderBeforeDays: number;
  reminderFrequency: ReminderFrequencyValue;
}

export interface TransactionFormSubmitData {
  accountId: number;
  amount: number;
  currency: string;
  type: TransactionTypeValue;
  note: string;
  transactionFromDate: string;
  transactionToDate: string | null;
  userCategoryId?: number;
  forecastTreatment: ForecastTreatmentValue;
  loan?: LoanFormPayload;
  files?: File[];
  imageUrls?: string[];
}

export interface TransactionFormProps {
  categories: Category[];
  accounts: Account[];
  onMetaChange?: () => Promise<void>;
  onSubmit: (data: TransactionFormSubmitData) => Promise<void>;
  loading: boolean;
  initialData?: TransactionFormInitialData;
  isEdit?: boolean;
}
