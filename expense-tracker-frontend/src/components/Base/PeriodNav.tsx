import { useTranslation } from "../../hook/useTranslation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import IconButton from "./IconButton";

interface Props {
  children: ReactNode;
  onPrev: () => void;
  onNext: () => void;
  disabled?: boolean;
}

/** Lùi / tiến một kỳ (tuần, tháng). */
export default function PeriodNav({
  children,
  onPrev,
  onNext,
  disabled,
}: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center rounded-lg border border-line bg-surface">
      <IconButton label={t.common.previousPeriod} onClick={onPrev} disabled={disabled}>
        <ChevronLeft />
      </IconButton>
      <div className="min-w-24 text-center text-sm font-medium">{children}</div>
      <IconButton label={t.common.nextPeriod} onClick={onNext} disabled={disabled}>
        <ChevronRight />
      </IconButton>
    </div>
  );
}
