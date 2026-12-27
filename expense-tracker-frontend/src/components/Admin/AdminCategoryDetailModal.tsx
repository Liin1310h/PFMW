import { useTranslation } from "../../hook/useTranslation";
import { getT } from "../../utils/i18n";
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
import ModalPortal from "../Base/ModalPortal";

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
  const { t } = useTranslation();
  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal onClose={onClose}>
    <div className="absolute inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-scrim pointer-events-auto"
        onClick={onClose}
      />

      <div
        className="relative z-10 mx-auto h-full w-full max-w-2xl pointer-events-auto overflow-hidden rounded-xl bg-surface border border-line shadow-overlay duration-300"
      >


        {/* Header */}
        <div className="relative z-10 flex items-center justify-between border-b border-line px-5 py-4">
          <div>

            <h2 className="text-lg font-semibold text-ink">
              {t.admin.templateCategoryDetails}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all"
            aria-label={t.common.close}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 h-[calc(100%-73px)] overflow-y-auto p-5 space-y-4 custom-scrollbar">
          {loading || !data ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-line border-t-primary" />
            </div>
          ) : (
            <>
              {/* Main information */}
              <div
                className="flex items-center gap-4 rounded-xl bg-subtle border border-line p-4"
              >
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-line"
                  style={{
                    backgroundColor: "rgb(var(--primary-soft))",
                  }}
                >
                  <DynamicIcon name={data.icon} size={24} color="rgb(var(--primary))" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xl font-semibold text-ink">
                      {data.name}
                    </p>

                    {data.isFallback && (
                      <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-semibold text-muted">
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
                  label={t.common.categoryType}
                  value={getCategoryTypeLabel(data.type)}
                  tone={
                    data.type === CATEGORY_TYPE_EXPENSE ? "expense" : "income"
                  }
                />

                <InfoCard
                  icon={<FolderTree size={17} />}
                  label={t.admin.categoryLevel}
                  value={
                    data.parentTemplateId === null
                      ? t.admin.topLevelCategory
                      : t.admin.subcategory
                  }
                  tone="default"
                />

                <InfoCard
                  icon={<Hash size={17} />}
                  label={t.admin.parentCategoryId}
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
                    label={t.admin.priority}
                    value={getSpendingPriorityLabel(data.spendingPriority)}
                    tone="default"
                  />
                )}
              </div>

              {/* Description */}
              <div
                className="rounded-xl bg-surface border border-line p-4"
              >
                <div className="flex items-center gap-2">
                  <FileText size={15} className="text-primary" />

                  <p className="text-sm font-medium text-muted">
                    {t.common.description}
                  </p>
                </div>

                <p className="mt-2 whitespace-pre-wrap text-sm font-normal leading-relaxed text-muted">
                  {data.description?.trim() ||
                    t.admin.thisTemplateCategoryHasNoDescription}
                </p>
              </div>

              {/* Timestamps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateCard
                  icon={<CalendarDays size={16} />}
                  label={t.admin.created}
                  value={formatDateTime(data.createdAt)}
                />

                <DateCard
                  icon={<Clock3 size={16} />}
                  label={t.admin.lastUpdated}
                  value={
                    data.updatedAt
                      ? formatDateTime(data.updatedAt)
                      : t.admin.notUpdated
                  }
                />
              </div>

              {/* Children */}
              <div
                className="rounded-xl bg-surface border border-line p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <FolderTree size={15} className="text-muted" />

                    <p className="text-sm font-medium text-muted">
                      {t.admin.subcategory}
                    </p>
                  </div>

                  <span className="rounded-full bg-subtle px-3 py-1 text-xs font-semibold text-muted">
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
                  <p className="mt-3 text-sm font-normal text-muted">
                    {t.admin.thisIsAStandaloneCategoryOr}
                  </p>
                )}
              </div>

              {/* Notes */}
              <div
                className="rounded-xl border border-line bg-primary-soft p-4"
              >
                <div className="flex items-start gap-3">
                  <ShieldCheck
                    size={18}
                    className="mt-0.5 shrink-0 text-muted"
                  />

                  <p className="text-sm font-medium leading-relaxed text-muted">
                    {t.admin.changingOrDeletingATemplateCategory}
                  </p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {onEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary py-4 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong"
                  >
                    <Edit2 size={15} />
                    {t.common.edit2}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-lg bg-subtle py-4 text-sm font-medium text-muted transition-all"
                >
                  {t.common.close}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

function TemplateStatusBadge({ active }: { active: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold   ${
        active
          ? "bg-primary-soft text-muted"
          : "bg-subtle text-muted"
      }`}
    >
      {active ? <CheckCircle2 size={12} /> : <PowerOff size={12} />}

      {active ? t.admin.suggested : t.admin.stopped}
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
      ? "text-primary"
      : tone === "income"
        ? "text-muted"
        : "text-muted";

  return (
    <div
      className="rounded-lg bg-surface border border-line p-4"
    >
      <div className={`flex items-center gap-2 ${toneClass}`}>
        {icon}

        <p className="text-sm font-medium">
          {label}
        </p>
      </div>

      <p className="mt-2 text-sm font-semibold text-ink">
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
      className="rounded-lg bg-surface border border-line p-4"
    >
      <div className="flex items-center gap-2 text-muted">
        {icon}

        <p className="text-sm font-medium">
          {label}
        </p>
      </div>

      <p className="mt-2 text-sm font-semibold text-ink">
        {value}
      </p>
    </div>
  );
}

function ChildTemplateItem({ template }: { template: AdminCategoryTemplate }) {
  const { t } = useTranslation();
  return (
    <div
      className={`flex items-center justify-between gap-3
      rounded-lg border px-3 py-3 ${
        template.isActive
          ? "border-line bg-subtle  "
          : "border-line bg-subtle opacity-65  "
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line"
          style={{
            backgroundColor: "rgb(var(--primary-soft))",
          }}
        >
          <DynamicIcon name={template.icon} size={17} color="rgb(var(--primary))" />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-ink">
              {template.name}
            </p>

            {template.isFallback && (
              <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-muted">
                {t.common.other}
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
      return getT().common.expense;

    case CATEGORY_TYPE_INCOME:
      return getT().common.income;

    default:
      return getT().admin.unknown;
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
      className={`rounded-full px-2 py-0.5 text-xs font-semibold  ${getSpendingPriorityClass(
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
      return getT().dashboard.prioMandatory;

    case SpendingPriority.Flexible:
      return getT().dashboard.prioFlexible;

    case SpendingPriority.Discretionary:
      return getT().common.optional;

    case SpendingPriority.Essential:
    default:
      return getT().dashboard.prioEssential;
  }
}

function getSpendingPriorityClass(
  value?: SpendingPriorityValue | null,
): string {
  switch (value ?? SpendingPriority.Essential) {
    case SpendingPriority.Mandatory:
      return "bg-primary-soft text-primary";

    case SpendingPriority.Flexible:
      return "bg-primary-soft text-muted";

    case SpendingPriority.Discretionary:
      return "bg-subtle text-muted";

    case SpendingPriority.Essential:
    default:
      return "bg-primary-soft text-muted";
  }
}
