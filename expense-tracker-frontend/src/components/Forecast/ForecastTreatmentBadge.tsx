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
      return "Định kỳ đã biết";
    case ForecastTreatment.Exceptional:
      return "Bất thường";
    default:
      return "Thông thường";
  }
}

export default function ForecastTreatmentBadge({
  value = ForecastTreatment.Normal,
  compact = false,
}: Props) {
  const normalizedValue = value ?? ForecastTreatment.Normal;

  const meta =
    normalizedValue === ForecastTreatment.RecurringKnown
      ? {
          label: "Định kỳ đã biết",
          description: "Không đưa vào dữ liệu học máy.",
          Icon: CalendarClock,
          className:
            "border-[#5F8A8B]/30 bg-[#5F8A8B]/12 text-[#5F8A8B]",
        }
      : normalizedValue === ForecastTreatment.Exceptional
        ? {
            label: "Bất thường",
            description: "Không đưa vào dữ liệu học máy.",
            Icon: CircleAlert,
            className:
              "border-[#C86B3C]/30 bg-[#C86B3C]/10 text-[#C86B3C]",
          }
        : {
            label: "Thông thường",
            description: "Được dùng để học thói quen chi tiêu.",
            Icon: Sparkles,
            className:
              "border-[#6F8F72]/30 bg-[#6F8F72]/12 text-[#6F8F72]",
          };

  const { Icon } = meta;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-black uppercase tracking-wider ${meta.className}`}
      >
        <Icon size={11} />
        {meta.label}
      </span>
    );
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border p-3 ${meta.className}`}
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
        <Icon size={17} />
      </div>

      <div>
        <p className="text-sm font-black">{meta.label}</p>
        <p className="mt-0.5 text-[10px] font-semibold opacity-70">
          {meta.description}
        </p>
      </div>
    </div>
  );
}
