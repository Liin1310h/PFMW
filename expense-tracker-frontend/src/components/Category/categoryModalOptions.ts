import { getT } from "../../utils/i18n";
import type { CategoryTemplate, CategoryType } from "../../types/category";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

export const EXPENSE_TYPE: CategoryType = 1;
export const INCOME_TYPE: CategoryType = 2;

export const AVAILABLE_ICONS = [
  "Utensils",
  "ShoppingBag",
  "Car",
  "Heart",
  "Home",
  "Gamepad",
  "Briefcase",
  "Gift",
  "Coffee",
  "Smartphone",
  "Music",
  "Camera",
  "Plane",
  "Dog",
  "Zap",
  "ShoppingBasket",
  "Dumbbell",
  "Stethoscope",
  "GraduationCap",
  "Baby",
  "Bicycle",
  "Bus",
  "Cookie",
  "Shirt",
  "User",
  "Settings",
  "Trophy",
  "Wallet",
  "Beer",
  "Pizza",
  "Tag",
  "Laptop",
  "Receipt",
  "Banknote",
  "CircleDollarSign",
  "House",
];

export const SPENDING_PRIORITY_OPTIONS: Array<{
  value: SpendingPriorityValue;
  label: string;
  description: string;
}> = [
  {
    value: SpendingPriority.Mandatory,
    get label() {
      return getT().dashboard.prioMandatory;
    },
    get description() {
      return getT().common.highPrioritySpendingThatIsHard;
    },
  },
  {
    value: SpendingPriority.Essential,
    get label() {
      return getT().dashboard.prioEssential;
    },
    get description() {
      return getT().common.neededForEverydayLife;
    },
  },
  {
    value: SpendingPriority.Flexible,
    get label() {
      return getT().dashboard.prioFlexible;
    },
    get description() {
      return getT().common.canBeAdjustedToBalanceThe;
    },
  },
  {
    value: SpendingPriority.Discretionary,
    get label() {
      return getT().common.optional;
    },
    get description() {
      return getT().common.canBeCutWithLittleEffect;
    },
  },
];

export const AVAILABLE_COLORS = [
  "#56488F",
  "#7A6DB0",
  "#A097C6",
  "#3F6C7A",
  "#6A93A0",
  "#4C7A63",
  "#86A894",
  "#8A5A78",
  "#B08AA2",
  "#9A5B52",
  "#C08C80",
  "#8A744A",
  "#B5A17A",
  "#4E5D8A",
  "#8590B5",
  "#6B6780",
];

export function flattenTemplates(templates: CategoryTemplate[]): CategoryTemplate[] {
  return templates.flatMap((template) => [
    template,
    ...flattenTemplates(template.children ?? []),
  ]);
}
