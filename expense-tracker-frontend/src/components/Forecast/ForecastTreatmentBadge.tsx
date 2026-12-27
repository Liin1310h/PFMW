import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import {
  CalendarClock,
  CircleAlert,
  Sparkles,
} from "lucide-react";

import {
  ForecastTreatment,
  type ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";

type Props = {
  value?: ForecastTreatmentValue | null;
  compact?: boolean;
};

export function getForecastTreatmentLabel(
  value?: ForecastTreatmentValue | null,
) {
  switch (value) {
    case ForecastTreatment.RecurringKnown:
      return getT().forecast.knownRecurring;
    case ForecastTreatment.Exceptional:
      return getT().forecast.unusual;
    default:
      return getT().forecast.regular;
  }
}

export default function ForecastTreatmentBadge({
  value = ForecastTreatment.Normal,
  compact = false,
}: Props) {
  const { t } = useTranslation();
  const normalizedValue = value ?? ForecastTreatment.Normal;

  const meta =
    normalizedValue === ForecastTreatment.RecurringKnown
      ? {
          label: t.forecast.knownRecurring,
          description: t.forecast.notUsedToLearnYourHabits,
          Icon: CalendarClock,
          className:
            "border-line bg-primary-soft text-muted",
        }
      : normalizedValue === ForecastTreatment.Exceptional
        ? {
            label: t.forecast.unusual,
            description: t.forecast.notUsedToLearnYourHabits,
            Icon: CircleAlert,
            className:
              "border-primary/40 bg-primary-soft text-primary",
          }
        : {
            label: t.forecast.regular,
            description: t.forecast.usedToLearnYourSpendingHabits,
            Icon: Sparkles,
            className:
              "border-line bg-primary-soft text-muted",
          };

  const { Icon } = meta;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-semibold   ${meta.className}`}
      >
        <Icon size={11} />
        {meta.label}
      </span>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-lg border p-3 ${meta.className}`}
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
        <Icon size={17} />
      </div>

      <div>
        <p className="text-sm font-semibold">{meta.label}</p>
        <p className="mt-0.5 text-sm font-medium opacity-70">
          {meta.description}
        </p>
      </div>
    </div>
  );
}
