export const RecurringFrequency = {
  Daily: 1,
  Weekly: 2,
  Monthly: 3,
  Yearly: 4,
} as const;

export type RecurringFrequency =
  (typeof RecurringFrequency)[keyof typeof RecurringFrequency];

export interface RecurringTransaction {
  id: number;

  name: string;

  amount: number;
  currency: string;

  frequency: RecurringFrequency;
  interval: number;

  startDate: string;
  nextOccurrenceDate: string;
  endDate?: string | null;

  accountId: number;
  accountName: string;

  userCategoryId: number;
  categoryName: string;

  note?: string | null;

  isActive: boolean;
  isReminderEnabled: boolean;

  createdAt: string;
  updatedAt?: string | null;
}

export interface RecurringTransactionWritePayload {
  name: string;

  amount: number;
  currency: string;

  frequency: RecurringFrequency;
  interval: number;

  startDate: string;
  endDate?: string | null;

  accountId: number;
  userCategoryId: number;

  note?: string | null;

  isActive: boolean;
  isReminderEnabled: boolean;
}

export interface SetRecurringTransactionActivePayload {
  isActive: boolean;
}
