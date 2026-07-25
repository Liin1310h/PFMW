import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Edit2,
  FileText,
  FolderTree,
  Hash,
  Layers3,
  PowerOff,
  ShieldCheck,
  X,
} from "lucide-react";

import type {
  AdminCategoryTemplate,
  AdminCategoryType,
} from "../../types/admin";

import { DynamicIcon } from "../Base/DynamicIcon";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

interface Props {
  isOpen: boolean;
  data: AdminCategoryTemplate | null;
  loading?: boolean;
  onClose: () => void;
  onEdit?: () => void;
}

const CATEGORY_TYPE_EXPENSE: AdminCategoryType = 1;
const CATEGORY_TYPE_INCOME: AdminCategoryType = 2;

export default function AdminCategoryDetailModal({
  isOpen,
  data,
  loading = false,
  onClose,
  onEdit,
}: Props) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-[#263B2B]/78 p-4 backdrop-blur-xl">
      <div
        className="absolute inset-0 bg-[#263B2B]/20 backdrop-blur-[2px] pointer-events-auto"
        onClick={onClose}
      />

      <div
        className="relative z-10 mx-auto h-full w-full max-w-2xl
        pointer-events-auto overflow-hidden
        rounded-[2rem]
        bg-[#FFF9E8] dark:bg-[#263B2B]
        border border-[#D6B56D]/50 dark:border-[#F4E7C5]/10
        shadow-[0_30px_90px_rgba(0,0,0,0.28)]
        animate-in slide-in-from-right-8 fade-in duration-300"
      >
        <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#D6B56D]/22 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/16 blur-3xl" />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between border-b border-[#D6B56D]/35 dark:border-[#F4E7C5]/10 px-5 py-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#6F8F72] dark:text-[#D6B56D]">
              Category template
            </p>

            <h2 className="text-lg font-black uppercase text-[#263B2B] dark:text-[#F4E7C5]">
              Chi tiết danh mục mẫu
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center
            rounded-2xl
            bg-[#F4E7C5]/70 text-[#263B2B]
            hover:bg-[#C86B3C] hover:text-[#FFF4D8]
            dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]
            dark:hover:bg-[#C86B3C]
            transition-all active:scale-95"
            aria-label="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 h-[calc(100%-73px)] overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {loading || !data ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#D6B56D]/40 border-t-[#C86B3C]" />
            </div>
          ) : (
            <>
              {/* Main information */}
              <div
                className="flex items-center gap-4 rounded-[2rem]
                bg-[#F4E7C5]/65 dark:bg-[#F4E7C5]/10
                border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
                p-4"
              >
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center
                  rounded-2xl border border-[#D6B56D]/35
                  dark:border-[#F4E7C5]/10"
                  style={{
                    backgroundColor: `${data.color}20`,
                  }}
                >
                  <DynamicIcon name={data.icon} size={24} color={data.color} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xl font-black text-[#263B2B] dark:text-[#F4E7C5]">
                      {data.name}
                    </p>

                    {data.isFallback && (
                      <span className="rounded-full bg-[#D6B56D]/20 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#9F7A2F]">
                        Fallback
                      </span>
                    )}
                  </div>
                </div>

                <TemplateStatusBadge active={data.isActive} />
              </div>

              {/* Basic properties */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <InfoCard
                  icon={<Layers3 size={17} />}
                  label="Loại danh mục"
                  value={getCategoryTypeLabel(data.type)}
                  tone={
                    data.type === CATEGORY_TYPE_EXPENSE ? "expense" : "income"
                  }
                />

                <InfoCard
                  icon={<FolderTree size={17} />}
                  label="Cấp danh mục"
                  value={
                    data.parentTemplateId === null
                      ? "Danh mục gốc"
                      : "Danh mục con"
                  }
                  tone="default"
                />

                <InfoCard
                  icon={<Hash size={17} />}
                  label="ID danh mục cha"
                  value={
                    data.parentTemplateId !== null
                      ? String(data.parentTemplateId)
                      : "--"
                  }
                  tone="default"
                />

                {data.type === CATEGORY_TYPE_EXPENSE && (
                  <InfoCard
                    icon={<ShieldCheck size={17} />}
                    label="Mức độ ưu tiên"
                    value={getSpendingPriorityLabel(data.spendingPriority)}
                    tone="default"
                  />
                )}
              </div>

              {/* Description */}
              <div
                className="rounded-[2rem]
                bg-[#FFF9E8] dark:bg-[#F4E7C5]/10
                border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
                p-4"
              >
                <div className="flex items-center gap-2">
                  <FileText size={15} className="text-[#C86B3C]" />

                  <p className="text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                    Mô tả
                  </p>
                </div>

                <p className="mt-2 whitespace-pre-wrap text-sm font-semibold leading-relaxed text-[#7A6F45] dark:text-[#F4E7C5]/65">
                  {data.description?.trim() ||
                    "Chưa có mô tả cho danh mục mẫu này."}
                </p>
              </div>

              {/* Timestamps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateCard
                  icon={<CalendarDays size={16} />}
                  label="Ngày tạo"
                  value={formatDateTime(data.createdAt)}
                />

                <DateCard
                  icon={<Clock3 size={16} />}
                  label="Cập nhật gần nhất"
                  value={
                    data.updatedAt
                      ? formatDateTime(data.updatedAt)
                      : "Chưa cập nhật"
                  }
                />
              </div>

              {/* Children */}
              <div
                className="rounded-[2rem]
                bg-[#FFF9E8] dark:bg-[#F4E7C5]/10
                border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
                p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FolderTree size={15} className="text-[#6F8F72]" />

                    <p className="text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                      Danh mục con
                    </p>
                  </div>

                  <span className="rounded-full bg-[#D6B56D]/18 px-3 py-1 text-[10px] font-black text-[#9F7A2F]">
                    {data.children.length}
                  </span>
                </div>

                {data.children.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {data.children
                      .slice()
                      .sort(
                        (first, second) =>
                          first.sortOrder - second.sortOrder ||
                          first.name.localeCompare(second.name),
                      )
                      .map((child) => (
                        <ChildTemplateItem key={child.id} template={child} />
                      ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/60">
                    Đây là danh mục độc lập hoặc chưa có danh mục con.
                  </p>
                )}
              </div>

              {/* Notes */}
              <div
                className="rounded-[2rem]
                border border-[#6F8F72]/25
                bg-[#6F8F72]/8 p-4
                dark:border-[#6F8F72]/20
                dark:bg-[#6F8F72]/10"
              >
                <div className="flex items-start gap-3">
                  <ShieldCheck
                    size={18}
                    className="mt-0.5 shrink-0 text-[#6F8F72]"
                  />

                  <p className="text-xs font-semibold leading-relaxed text-[#55745A] dark:text-[#A8C7A3]">
                    Thay đổi hoặc xóa danh mục mẫu không ảnh hưởng đến các danh
                    mục người dùng đã sao chép trước đó.
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {onEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="flex flex-1 items-center justify-center gap-2
                    rounded-2xl bg-[#C86B3C] py-4
                    text-[10px] font-black uppercase tracking-widest
                    text-[#FFF4D8]
                    shadow-[0_14px_32px_rgba(200,107,60,0.22)]
                    transition-all hover:bg-[#9F4D2E]
                    active:scale-95"
                  >
                    <Edit2 size={15} />
                    Chỉnh sửa
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-2xl
                  bg-[#F4E7C5]/70 py-4
                  text-[10px] font-black uppercase tracking-widest
                  text-[#7A6F45]
                  transition-all active:scale-95
                  dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
                >
                  Đóng
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TemplateStatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[9px] font-black uppercase tracking-wider ${
        active
          ? "bg-[#6F8F72]/15 text-[#6F8F72]"
          : "bg-[#BFA66A]/18 text-[#8B7645]"
      }`}
    >
      {active ? <CheckCircle2 size={12} /> : <PowerOff size={12} />}

      {active ? "Đang đề xuất" : "Đã ngừng"}
    </span>
  );
}

interface InfoCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "expense" | "income" | "default";
}

function InfoCard({ icon, label, value, tone }: InfoCardProps) {
  const toneClass =
    tone === "expense"
      ? "text-[#C86B3C]"
      : tone === "income"
        ? "text-[#6F8F72]"
        : "text-[#5F8A8B]";

  return (
    <div
      className="rounded-2xl
      bg-[#FFF9E8] dark:bg-[#F4E7C5]/10
      border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
      p-4"
    >
      <div className={`flex items-center gap-2 ${toneClass}`}>
        {icon}

        <p className="text-[10px] font-black uppercase tracking-widest">
          {label}
        </p>
      </div>

      <p className="mt-2 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
        {value}
      </p>
    </div>
  );
}

interface DateCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function DateCard({ icon, label, value }: DateCardProps) {
  return (
    <div
      className="rounded-2xl
      bg-[#FFF9E8] dark:bg-[#F4E7C5]/10
      border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
      p-4"
    >
      <div className="flex items-center gap-2 text-[#5F8A8B]">
        {icon}

        <p className="text-[10px] font-black uppercase tracking-widest">
          {label}
        </p>
      </div>

      <p className="mt-2 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
        {value}
      </p>
    </div>
  );
}

function ChildTemplateItem({ template }: { template: AdminCategoryTemplate }) {
  return (
    <div
      className={`flex items-center justify-between gap-3
      rounded-2xl border px-3 py-3 ${
        template.isActive
          ? "border-[#D6B56D]/25 bg-[#F4E7C5]/55 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5"
          : "border-[#BFA66A]/20 bg-[#E8E2D1]/45 opacity-65 dark:border-[#F4E7C5]/5 dark:bg-black/10"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center
          rounded-xl border border-[#D6B56D]/20"
          style={{
            backgroundColor: `${template.color}20`,
          }}
        >
          <DynamicIcon name={template.icon} size={17} color={template.color} />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
              {template.name}
            </p>

            {template.isFallback && (
              <span className="rounded-full bg-[#D6B56D]/20 px-2 py-0.5 text-[8px] font-black uppercase text-[#9F7A2F]">
                Khác
              </span>
            )}

            {template.type === CATEGORY_TYPE_EXPENSE && (
              <SpendingPriorityBadge value={template.spendingPriority} />
            )}
          </div>
        </div>
      </div>

      <TemplateStatusBadge active={template.isActive} />
    </div>
  );
}

function getCategoryTypeLabel(type: AdminCategoryType): string {
  switch (type) {
    case CATEGORY_TYPE_EXPENSE:
      return "Chi tiêu";

    case CATEGORY_TYPE_INCOME:
      return "Thu nhập";

    default:
      return "Không xác định";
  }
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "--";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function SpendingPriorityBadge({
  value,
}: {
  value?: SpendingPriorityValue | null;
}) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[8px] font-black uppercase ${getSpendingPriorityClass(
        value,
      )}`}
    >
      {getSpendingPriorityLabel(value)}
    </span>
  );
}

function getSpendingPriorityLabel(
  value?: SpendingPriorityValue | null,
): string {
  switch (value ?? SpendingPriority.Essential) {
    case SpendingPriority.Mandatory:
      return "Bắt buộc";

    case SpendingPriority.Flexible:
      return "Linh hoạt";

    case SpendingPriority.Discretionary:
      return "Tùy ý";

    case SpendingPriority.Essential:
    default:
      return "Thiết yếu";
  }
}

function getSpendingPriorityClass(
  value?: SpendingPriorityValue | null,
): string {
  switch (value ?? SpendingPriority.Essential) {
    case SpendingPriority.Mandatory:
      return "bg-[#C86B3C]/14 text-[#C86B3C]";

    case SpendingPriority.Flexible:
      return "bg-[#5F8A8B]/14 text-[#5F8A8B]";

    case SpendingPriority.Discretionary:
      return "bg-[#D6B56D]/20 text-[#9F7A2F]";

    case SpendingPriority.Essential:
    default:
      return "bg-[#6F8F72]/14 text-[#6F8F72]";
  }
}
