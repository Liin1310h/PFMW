import { Edit2, Trash2 } from "lucide-react";
import { DynamicIcon } from "../Base/DynamicIcon";
import { formatMoney } from "../../utils/formatMoney";
import type { BudgetRow } from "../../types/budget";

interface Props {
  row: BudgetRow;
  onEdit: (row: BudgetRow) => void;
  onDelete: () => void | Promise<void>;
}

export default function BudgetItem({ row, onEdit, onDelete }: Props) {
  const progressWidth =
    row.amount > 0 ? Math.max(0, Math.min(row.percent, 100)) : 0;

  const canDelete = typeof row.budgetId === "number";

  const progressColor =
    row.status === "danger"
      ? "bg-[#C86B3C]"
      : row.status === "warning"
        ? "bg-[#D6B56D]"
        : row.status === "safe"
          ? "bg-[#6F8F72]"
          : "bg-[#BFA66A]";

  const badgeClass =
    row.status === "danger"
      ? "bg-[#C86B3C]/14 text-[#C86B3C] dark:bg-[#C86B3C]/20 dark:text-[#F0A07C]"
      : row.status === "warning"
        ? "bg-[#D6B56D]/22 text-[#9F7A2F] dark:bg-[#D6B56D]/20 dark:text-[#D6B56D]"
        : row.status === "safe"
          ? "bg-[#6F8F72]/15 text-[#6F8F72] dark:bg-[#6F8F72]/25 dark:text-[#A8C7A3]"
          : "bg-[#F4E7C5]/80 text-[#7A6F45] dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]/70";

  const badgeLabel =
    row.status === "danger"
      ? "Vượt mức"
      : row.status === "warning"
        ? "Cảnh báo"
        : row.status === "safe"
          ? "An toàn"
          : "Chưa đặt";

  const alertLabel =
    row.status === "danger"
      ? "Vượt"
      : row.status === "warning"
        ? "Sắp vượt"
        : row.status === "safe"
          ? "An toàn"
          : "Chưa đặt";

  const alertColor =
    row.status === "danger"
      ? "text-[#C86B3C]"
      : row.status === "warning"
        ? "text-[#9F7A2F] dark:text-[#D6B56D]"
        : row.status === "safe"
          ? "text-[#6F8F72]"
          : "text-[#7A6F45] dark:text-[#F4E7C5]/60";

  return (
    <div className="px-4 py-4 transition-colors hover:bg-[#F4E7C5]/55 dark:hover:bg-[#F4E7C5]/10 md:px-5">
      {/* Mobile / tablet */}
      <div className="space-y-4 xl:hidden">
        <div className="flex items-start gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: `${row.categoryColor || "#6F8F72"}20`,
            }}
          >
            <DynamicIcon
              name={row.categoryIcon || "Tag"}
              size={18}
              color={row.categoryColor || "#6F8F72"}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
                  {row.categoryName}
                </p>

                <span
                  className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${badgeClass}`}
                >
                  {badgeLabel}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onEdit(row)}
                  className="rounded-xl p-2
                  text-[#5F8A8B]
                  transition-all
                  hover:bg-[#5F8A8B]
                  hover:text-[#FFF4D8]
                  active:scale-95"
                  title={row.budgetId ? "Chỉnh sửa ngân sách" : "Đặt ngân sách"}
                >
                  <Edit2 size={16} />
                </button>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void onDelete()}
                    className="rounded-xl p-2
                    text-[#C86B3C]
                    transition-all
                    hover:bg-[#C86B3C]
                    hover:text-[#FFF4D8]
                    active:scale-95"
                    title="Xóa ngân sách"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ValueCard
            label="Ngân sách"
            value={formatMoney(row.amount, row.currency)}
            subValue={
              row.originalAmount !== row.amount
                ? `Gốc: ${formatMoney(row.originalAmount, row.currency)}`
                : undefined
            }
          />

          <ValueCard
            label="Đã chi"
            value={formatMoney(row.spent, row.currency)}
          />

          <ValueCard
            label="Còn lại"
            value={formatMoney(row.remaining, row.currency)}
            valueClassName={
              row.remaining < 0 ? "text-[#C86B3C]" : "text-[#6F8F72]"
            }
          />
        </div>

        <div
          className="rounded-2xl
          border border-[#D6B56D]/30
          bg-[#F4E7C5]/65 p-3
          dark:border-[#F4E7C5]/10
          dark:bg-[#F4E7C5]/10"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
              Tiến độ
            </p>

            <div className="flex items-center gap-2">
              <p className="text-xs font-black text-[#263B2B] dark:text-[#F4E7C5]">
                {row.amount > 0 ? `${row.percent.toFixed(0)}%` : "--"}
              </p>

              <span
                className={`text-[10px] font-black uppercase ${alertColor}`}
              >
                {alertLabel}
              </span>
            </div>
          </div>

          <ProgressBar width={progressWidth} colorClass={progressColor} />
        </div>
      </div>

      {/* Desktop */}
      <div
        className="hidden items-center gap-4 xl:grid
        xl:grid-cols-[1.3fr_1fr_1fr_1fr_1.3fr_.7fr_.8fr]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: `${row.categoryColor || "#6F8F72"}20`,
            }}
          >
            <DynamicIcon
              name={row.categoryIcon || "Tag"}
              size={18}
              color={row.categoryColor || "#6F8F72"}
            />
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
              {row.categoryName}
            </p>

            <span
              className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
        </div>

        <DesktopValue
          label="Ngân sách"
          value={formatMoney(row.amount, row.currency)}
          subValue={
            row.originalAmount !== row.amount
              ? `Gốc: ${formatMoney(row.originalAmount, row.currency)}`
              : undefined
          }
        />

        <DesktopValue
          label="Đã chi"
          value={formatMoney(row.spent, row.currency)}
        />

        <DesktopValue
          label="Còn lại"
          value={formatMoney(row.remaining, row.currency)}
          valueClassName={
            row.remaining < 0 ? "text-[#C86B3C]" : "text-[#6F8F72]"
          }
        />

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
              Tiến độ
            </p>

            <p className="text-xs font-black text-[#263B2B] dark:text-[#F4E7C5]">
              {row.amount > 0 ? `${row.percent.toFixed(0)}%` : "--"}
            </p>
          </div>

          <ProgressBar width={progressWidth} colorClass={progressColor} />
        </div>

        <div className="text-center">
          <p className="mb-1 text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
            Trạng thái
          </p>

          <p className={`text-sm font-black ${alertColor}`}>{alertLabel}</p>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onEdit(row)}
            className="rounded-xl p-2
            text-[#5F8A8B]
            transition-all
            hover:bg-[#5F8A8B]
            hover:text-[#FFF4D8]
            active:scale-95"
            title={row.budgetId ? "Chỉnh sửa ngân sách" : "Đặt ngân sách"}
          >
            <Edit2 size={16} />
          </button>

          {canDelete && (
            <button
              type="button"
              onClick={() => void onDelete()}
              className="rounded-xl p-2
              text-[#C86B3C]
              transition-all
              hover:bg-[#C86B3C]
              hover:text-[#FFF4D8]
              active:scale-95"
              title="Xóa ngân sách"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ValueCard({
  label,
  value,
  subValue,
  valueClassName,
}: {
  label: string;
  value: string;
  subValue?: string;
  valueClassName?: string;
}) {
  return (
    <div
      className="rounded-2xl
      border border-[#D6B56D]/30
      bg-[#F4E7C5]/65 p-3
      dark:border-[#F4E7C5]/10
      dark:bg-[#F4E7C5]/10"
    >
      <p className="mb-1 text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
        {label}
      </p>

      <p
        className={`break-words text-sm font-black ${
          valueClassName ?? "text-[#263B2B] dark:text-[#F4E7C5]"
        }`}
      >
        {value}
      </p>

      {subValue && (
        <p className="mt-1 text-[10px] text-[#7A6F45] dark:text-[#F4E7C5]/60">
          {subValue}
        </p>
      )}
    </div>
  );
}

function DesktopValue({
  label,
  value,
  subValue,
  valueClassName,
}: {
  label: string;
  value: string;
  subValue?: string;
  valueClassName?: string;
}) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-black uppercase text-[#6F8F72] dark:text-[#D6B56D]">
        {label}
      </p>

      <p
        className={`text-sm font-black ${
          valueClassName ?? "text-[#263B2B] dark:text-[#F4E7C5]"
        }`}
      >
        {value}
      </p>

      {subValue && (
        <p className="mt-1 text-[11px] text-[#7A6F45] dark:text-[#F4E7C5]/60">
          {subValue}
        </p>
      )}
    </div>
  );
}

function ProgressBar({
  width,
  colorClass,
}: {
  width: number;
  colorClass: string;
}) {
  return (
    <div
      className="h-2.5 overflow-hidden rounded-full
      border border-[#D6B56D]/25
      bg-[#FFF9E8]
      dark:border-[#F4E7C5]/10
      dark:bg-[#263B2B]/80"
    >
      <div
        className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
        style={{
          width: `${width}%`,
        }}
      />
    </div>
  );
}
