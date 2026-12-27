import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
import { useMemo, useState } from "react";
import {
  BrainCircuit,
  CalendarClock,
  CircleAlert,
  Sparkles,
} from "lucide-react";

import SearchableSelect from "../Base/SearchableSelect";

import {
  ForecastTreatment,
  type ForecastTreatment as ForecastTreatmentValue,
} from "../../types/enum";

interface ForecastTreatmentOption {
  value: ForecastTreatmentValue;
  label: string;
  description: string;
  icon: "normal" | "recurring" | "exceptional";
}

interface ForecastTreatmentSelectProps {
  value: ForecastTreatmentValue;
  onChange: (value: ForecastTreatmentValue) => void;
  disabled?: boolean;
}

const forecastTreatmentOptions: ForecastTreatmentOption[] = [
  {
    value: ForecastTreatment.Normal,
    get label() {
      return getT().common.regularSpending;
    },
    get description() {
      return getT().common.usedToLearnAndForecastYour;
    },
    icon: "normal",
  },
  {
    value: ForecastTreatment.RecurringKnown,
    get label() {
      return getT().common.knownRecurringPayment;
    },
    get description() {
      return getT().forecast.knownInAdvanceSoItIs;
    },
    icon: "recurring",
  },
  {
    value: ForecastTreatment.Exceptional,
    get label() {
      return getT().common.unusualSpending;
    },
    get description() {
      return getT().forecast.rareSpendingThatDoesNotReflect;
    },
    icon: "exceptional",
  },
];

function ForecastTreatmentIcon({
  icon,
  size,
}: {
  icon: ForecastTreatmentOption["icon"];
  size: number;
}) {
  if (icon === "recurring") {
    return <CalendarClock size={size} className="text-muted" />;
  }

  if (icon === "exceptional") {
    return <CircleAlert size={size} className="text-primary" />;
  }

  return <Sparkles size={size} className="text-muted" />;
}

export default function ForecastTreatmentSelect({
  value,
  onChange,
  disabled = false,
}: ForecastTreatmentSelectProps) {
  const { t } = useTranslation();
  const [searchValue, setSearchValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const selectedOption = useMemo(
    () =>
      forecastTreatmentOptions.find((option) => option.value === value) ??
      forecastTreatmentOptions[0],
    [value],
  );

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-muted flex items-center gap-2 ml-2">
        <BrainCircuit size={12} />
        {t.common.useInTheForecast}
      </label>

      <div className={disabled ? "pointer-events-none opacity-70" : ""}>
        <SearchableSelect
          items={forecastTreatmentOptions}
          value={selectedOption}
          placeholder={t.forecast.chooseHowTheForecastUsesThis}
          onChange={(option) => onChange(option.value)}
          getLabel={(option) => option.label}
          getKey={(option) => option.value}
          searchValue={searchValue}
          setSearchValue={setSearchValue}
          isFocused={isFocused}
          setIsFocused={setIsFocused}
          isOpen={isOpen}
          setIsOpen={setIsOpen}
          renderIcon={(option) => (
            <ForecastTreatmentIcon icon={option?.icon ?? "normal"} size={20} />
          )}
          renderItem={(option, selected) => (
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  option.value === ForecastTreatment.Normal
                    ? "bg-primary-soft"
                    : option.value === ForecastTreatment.RecurringKnown
                      ? "bg-primary-soft"
                      : "bg-primary-soft"
                }`}
              >
                <ForecastTreatmentIcon icon={option.icon} size={16} />
              </div>

              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold">
                  {option.label}
                </span>

                <span className="text-sm font-medium">
                  {option.description}
                </span>
              </div>

              {selected && (
                <div className="ml-auto h-2 w-2 shrink-0 rounded-full bg-primary" />
              )}
            </div>
          )}
        />
      </div>
    </div>
  );
}
