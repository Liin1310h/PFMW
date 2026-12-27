import { getT } from "../../utils/i18n";
import { RecurringFrequency } from "../../types/recurringTransaction";

type RecurrenceOption = {
  value: RecurringFrequency;
  label: string;
  description: string;
  unit: string;
};

export const recurrenceOptions: RecurrenceOption[] = [
  {
    value: RecurringFrequency.Daily,
    get label() {
      return getT().common.daily;
    },
    get description() {
      return getT().recurring.repeatEveryFewDays;
    },
    get unit() {
      return getT().common.days;
    },
  },
  {
    value: RecurringFrequency.Weekly,
    get label() {
      return getT().common.weekly;
    },
    get description() {
      return getT().recurring.repeatEveryFewWeeks;
    },
    get unit() {
      return getT().recurring.weeks;
    },
  },
  {
    value: RecurringFrequency.Monthly,
    get label() {
      return getT().common.monthly;
    },
    get description() {
      return getT().recurring.repeatEveryFewMonths;
    },
    get unit() {
      return getT().common.months;
    },
  },
  {
    value: RecurringFrequency.Yearly,
    get label() {
      return getT().recurring.yearly;
    },
    get description() {
      return getT().recurring.repeatEveryFewYears;
    },
    get unit() {
      return getT().common.years;
    },
  },
];

/** Ngày hôm nay theo máy người dùng, dạng YYYY-MM-DD. */
export function getTodayValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();

  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}
