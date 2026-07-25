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
    label: "Chi tiêu thông thường",
    description: "Được dùng để học và dự báo thói quen chi tiêu.",
    icon: "normal",
  },
  {
    value: ForecastTreatment.RecurringKnown,
    label: "Khoản định kỳ đã biết",
    description: "Khoản đã biết trước và không được đưa vào dữ liệu học máy.",
    icon: "recurring",
  },
  {
    value: ForecastTreatment.Exceptional,
    label: "Chi tiêu bất thường",
    description: "Khoản hiếm gặp và không đại diện cho thói quen chi tiêu.",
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
    return <CalendarClock size={size} className="text-[#5F8A8B]" />;
  }

  if (icon === "exceptional") {
    return <CircleAlert size={size} className="text-[#C86B3C]" />;
  }

  return <Sparkles size={size} className="text-[#6F8F72]" />;
}

export default function ForecastTreatmentSelect({
  value,
  onChange,
  disabled = false,
}: ForecastTreatmentSelectProps) {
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
      <label className="text-[10px] font-black text-[#6F8F72] dark:text-[#D6B56D] uppercase flex items-center gap-2 ml-2 tracking-wider">
        <BrainCircuit size={12} />
        Xử lý trong dự báo
      </label>

      <div className={disabled ? "pointer-events-none opacity-70" : ""}>
        <SearchableSelect
          items={forecastTreatmentOptions}
          value={selectedOption}
          placeholder="Chọn cách xử lý trong dự báo"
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
                    ? "bg-[#6F8F72]/15"
                    : option.value === ForecastTreatment.RecurringKnown
                      ? "bg-[#5F8A8B]/12"
                      : "bg-[#C86B3C]/12"
                }`}
              >
                <ForecastTreatmentIcon icon={option.icon} size={16} />
              </div>

              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-black">
                  {option.label}
                </span>

                <span className="text-[9px] font-bold">
                  {option.description}
                </span>
              </div>

              {selected && (
                <div className="ml-auto h-2 w-2 shrink-0 rounded-full bg-[#C86B3C]" />
              )}
            </div>
          )}
        />
      </div>
    </div>
  );
}
