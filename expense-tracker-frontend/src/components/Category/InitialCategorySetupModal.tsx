import { useTranslation } from "../../hook/useTranslation";
import { fillText, getT } from "../../utils/i18n";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Sparkles, X } from "lucide-react";
import toast from "react-hot-toast";

import { DynamicIcon } from "../Base/DynamicIcon";

import {
  getCategoryTemplates,
  initializeCategoriesFromTemplates,
} from "../../services/categoriesService";

import type { CategoryTemplate, CategoryType } from "../../types/category";
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

const EXPENSE_TYPE: CategoryType = 1;
const INCOME_TYPE: CategoryType = 2;

export default function InitialCategorySetupModal({
  isOpen,
  onClose,
  onSuccess,
}: Props) {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<CategoryTemplate[]>([]);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());

  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());

  const [loading, setLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    let cancelled = false;

    const loadTemplates = async () => {
      setLoading(true);

      try {
        const data = await getCategoryTemplates();

        if (cancelled) {
          return;
        }

        const roots = normalizeTemplates(data ?? []);

        setTemplates(roots);

        /*
         * Mặc định mở tất cả nhóm để người dùng
         * nhìn thấy cả cha và con.
         */
        setExpandedIds(new Set(roots.map((template) => template.id)));

        setSelectedIds(new Set());
      } catch (error) {
        console.error("Load templates error:", error);

        toast.error(getT().category.couldNotLoadTheSuggestedCategories);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadTemplates();

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const groupedTemplates = useMemo(() => {
    return {
      expense: templates.filter((item) => item.type === EXPENSE_TYPE),

      income: templates.filter((item) => item.type === INCOME_TYPE),
    };
  }, [templates]);

  const selectedCount = selectedIds.size;

  const toggleExpand = (id: number) => {
    setExpandedIds((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  };

  const toggleRoot = (root: CategoryTemplate) => {
    setSelectedIds((current) => {
      const next = new Set(current);

      if (next.has(root.id)) {
        /*
         * Bỏ cha thì bỏ toàn bộ con.
         */
        next.delete(root.id);

        root.children.forEach((child) => {
          next.delete(child.id);
        });
      } else {
        /*
         * Tick cha chỉ chọn cha.
         * Người dùng tự chọn các danh mục con cần dùng.
         */
        next.add(root.id);
      }

      return next;
    });
  };

  const toggleChild = (root: CategoryTemplate, child: CategoryTemplate) => {
    if (child.isFallback) {
      return;
    }

    setSelectedIds((current) => {
      const next = new Set(current);

      if (next.has(child.id)) {
        next.delete(child.id);
      } else {
        next.add(root.id);
        next.add(child.id);
      }

      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(
      new Set(
        templates.flatMap((root) => [
          root.id,

          ...root.children
            .filter((child) => !child.isFallback)
            .map((child) => child.id),
        ]),
      ),
    );
  };

  const clearAll = () => {
    setSelectedIds(new Set());
  };

  const handleConfirm = async () => {
    if (selectedIds.size === 0) {
      toast.error(t.category.chooseAtLeastOneCategory);
      return;
    }

    setSubmitting(true);

    try {
      await initializeCategoriesFromTemplates({
        templateIds: Array.from(selectedIds),
      });

      toast.success(t.category.theSelectedCategoriesWereAdded);

      await onSuccess();
      onClose();
    } catch (error) {
      console.error("Initialize categories error:", error);

      toast.error(getErrorMessage(error, t.category.couldNotSetUpTheCategories));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <section
      className="relative w-full overflow-hidden rounded-xl border border-line bg-surface"
    >


      {/* Header */}
      <div className="relative z-10 flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="mt-1 text-lg font-semibold text-ink sm:text-xl">
            {t.category.suggestedCategories}
          </h2>

          <p className="mt-1 max-w-2xl text-sm font-medium text-muted">
            {t.category.chooseTheCategoriesYouNeedYou}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          title={t.survey.skip}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink transition-all hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
        >
          <X size={20} />
        </button>
      </div>

      {/* Thanh công cụ */}
      <div className="relative z-10 flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-sm font-medium text-muted">
          {t.category.selected} <strong className="text-primary">{selectedCount}</strong>{" "}
          {t.category.categories}
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={clearAll}
            disabled={submitting || selectedCount === 0}
            className="rounded-xl px-3 py-2 text-sm font-medium text-muted transition-all hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.category.clearSelection}
          </button>

          <button
            type="button"
            onClick={selectAll}
            disabled={submitting || templates.length === 0}
            className="rounded-xl bg-primary-soft px-3 py-2 text-sm font-medium text-muted transition-all hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t.category.selectAll}
          </button>
        </div>
      </div>

      {/* Nội dung */}
      <div className="relative z-10 p-5 sm:p-6">
        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-line border-t-primary" />
          </div>
        ) : templates.length === 0 ? (
          <div className="flex min-h-52 flex-col items-center justify-center text-center">
            <Sparkles size={32} className="text-muted" />

            <p className="mt-3 text-sm font-semibold text-ink">
              {t.category.noSuggestedCategoriesYet}
            </p>

            <p className="mt-1 text-sm font-medium text-muted">
              {t.category.theAdministratorHasNotSetUp}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <TemplateSection
              title={t.category.expenseCategories}
              templates={groupedTemplates.expense}
              selectedIds={selectedIds}
              expandedIds={expandedIds}
              onToggleExpand={toggleExpand}
              onToggleRoot={toggleRoot}
              onToggleChild={toggleChild}
            />

            <TemplateSection
              title={t.category.incomeCategories}
              templates={groupedTemplates.income}
              selectedIds={selectedIds}
              expandedIds={expandedIds}
              onToggleExpand={toggleExpand}
              onToggleRoot={toggleRoot}
              onToggleChild={toggleChild}
            />
          </div>
        )}
      </div>

      {/* Action */}
      <div
        className="relative z-10 flex flex-col-reverse gap-3 border-t border-line bg-subtle p-5 sm:flex-row sm:justify-end"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg bg-subtle px-7 py-3.5 text-sm font-medium text-muted transition-all hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t.survey.skip}
        </button>

        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={submitting || loading || selectedIds.size === 0}
          className="rounded-lg bg-primary px-8 py-3.5 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? t.category.adding : fillText(t.category.confirm, selectedIds.size)}
        </button>
      </div>
    </section>
  );
}

interface TemplateSectionProps {
  title: string;
  templates: CategoryTemplate[];
  selectedIds: Set<number>;
  expandedIds: Set<number>;

  onToggleExpand: (id: number) => void;
  onToggleRoot: (root: CategoryTemplate) => void;
  onToggleChild: (root: CategoryTemplate, child: CategoryTemplate) => void;
}

function TemplateSection({
  title,
  templates,
  selectedIds,
  expandedIds,
  onToggleExpand,
  onToggleRoot,
  onToggleChild,
}: TemplateSectionProps) {
  const { t } = useTranslation();
  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold text-ink">
        {title}
      </h3>

      <div className="space-y-3">
        {templates.map((root) => {
          const expanded = expandedIds.has(root.id);

          return (
            <div
              key={root.id}
              className="overflow-hidden rounded-lg border border-line bg-surface"
            >
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() => onToggleExpand(root.id)}
                  className="text-muted"
                >
                  {expanded ? (
                    <ChevronDown size={17} />
                  ) : (
                    <ChevronRight size={17} />
                  )}
                </button>

                <CategoryCheckbox
                  checked={selectedIds.has(root.id)}
                  onClick={() => onToggleRoot(root)}
                />

                <CategoryTemplateIdentity template={root} />
              </div>

              {expanded && root.children.length > 0 && (
                <div className="space-y-2 border-t border-line px-4 py-3">
                  {root.children.map((child) => (
                    <div
                      key={child.id}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                        child.isFallback
                          ? "border border-dashed border-line bg-subtle"
                          : "bg-subtle "
                      }`}
                    >
                      {child.isFallback ? (
                        <div
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line bg-subtle text-muted"
                          title={t.category.thisCategoryIsAddedAutomatically}
                        >
                          <Check size={13} />
                        </div>
                      ) : (
                        <CategoryCheckbox
                          checked={selectedIds.has(child.id)}
                          onClick={() => onToggleChild(root, child)}
                        />
                      )}

                      <CategoryTemplateIdentity template={child} small />

                      {child.isFallback && (
                        <span
                          className="shrink-0 rounded-full bg-subtle px-2 py-1 text-xs font-semibold text-muted"
                        >
                          {t.category.addedAutomatically}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CategoryCheckbox({
  checked,
  onClick,
}: {
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
        checked
          ? "border-line bg-primary text-on-primary"
          : "border-line bg-transparent"
      }`}
    >
      {checked && <Check size={13} />}
    </button>
  );
}

function CategoryTemplateIdentity({
  template,
  small = false,
}: {
  template: CategoryTemplate;
  small?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl ${
          small ? "h-8 w-8" : "h-10 w-10"
        }`}
        style={{
          backgroundColor: "rgb(var(--primary-soft))",
        }}
      >
        <DynamicIcon
          name={template.icon}
          size={small ? 15 : 18}
          color="rgb(var(--primary))"
        />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-ink">
            {template.name}
          </p>

          {template.type === EXPENSE_TYPE && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold   ${getSpendingPriorityClass(
                template.spendingPriority,
              )}`}
            >
              {getSpendingPriorityLabel(template.spendingPriority)}
            </span>
          )}
        </div>

        {template.description && (
          <p className="mt-0.5 line-clamp-1 text-sm font-medium text-muted">
            {template.description}
          </p>
        )}
      </div>
    </div>
  );
}

function normalizeTemplates(templates: CategoryTemplate[]): CategoryTemplate[] {
  return templates
    .filter(
      (template) =>
        template.isActive &&
        !template.isFallback &&
        template.parentTemplateId === null,
    )
    .map((template) => ({
      ...template,

      children: (template.children ?? [])
        .filter((child) => child.isActive)
        .sort((first, second) => {
          if (first.isFallback !== second.isFallback) {
            return first.isFallback ? 1 : -1;
          }

          return (
            first.sortOrder - second.sortOrder ||
            first.name.localeCompare(second.name, "vi")
          );
        }),
    }))
    .sort(
      (first, second) =>
        first.sortOrder - second.sortOrder ||
        first.name.localeCompare(second.name, "vi"),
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
