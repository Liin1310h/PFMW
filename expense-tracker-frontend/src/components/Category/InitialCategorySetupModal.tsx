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

        toast.error("Không thể tải danh mục đề xuất.");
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
      toast.error("Vui lòng chọn ít nhất một danh mục.");
      return;
    }

    setSubmitting(true);

    try {
      await initializeCategoriesFromTemplates({
        templateIds: Array.from(selectedIds),
      });

      toast.success("Đã thêm các danh mục đã chọn.");

      await onSuccess();
      onClose();
    } catch (error) {
      console.error("Initialize categories error:", error);

      toast.error(getErrorMessage(error, "Không thể khởi tạo danh mục."));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <section
      className="relative w-full overflow-hidden
    rounded-[2rem]
    border border-[#D6B56D]/40
    bg-[#FFF9E8]/90
    shadow-[0_14px_35px_rgba(38,59,43,0.06)]
    dark:border-[#F4E7C5]/10
    dark:bg-[#263B2B]/70"
    >
      <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#D6B56D]/18 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/12 blur-3xl" />

      {/* Header */}
      <div className="relative z-10 flex items-start justify-between gap-4 border-b border-[#D6B56D]/35 px-5 py-5 dark:border-[#F4E7C5]/10 sm:px-6">
        <div className="min-w-0">
          <h2 className="mt-1 text-lg font-black text-[#263B2B] dark:text-[#F4E7C5] sm:text-xl">
            Danh mục đề xuất
          </h2>

          <p className="mt-1 max-w-2xl text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/55">
            Chọn các danh mục phù hợp với nhu cầu của bạn. Bạn vẫn có thể chỉnh
            sửa hoặc thêm danh mục khác sau này.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          title="Để sau"
          className="flex h-10 w-10 shrink-0 items-center justify-center
        rounded-2xl
        bg-[#F4E7C5]/70
        text-[#263B2B]
        transition-all
        hover:bg-[#C86B3C]
        hover:text-[#FFF4D8]
        active:scale-95
        disabled:cursor-not-allowed
        disabled:opacity-50
        dark:bg-[#F4E7C5]/10
        dark:text-[#F4E7C5]"
        >
          <X size={20} />
        </button>
      </div>

      {/* Thanh công cụ */}
      <div className="relative z-10 flex flex-col gap-3 border-b border-[#D6B56D]/25 px-5 py-3 dark:border-[#F4E7C5]/10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs font-bold text-[#6F8F72] dark:text-[#D6B56D]">
          Đã chọn <strong className="text-[#C86B3C]">{selectedCount}</strong>{" "}
          danh mục
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={clearAll}
            disabled={submitting || selectedCount === 0}
            className="rounded-xl px-3 py-2
          text-[10px] font-black uppercase
          text-[#7A6F45]
          transition-all
          hover:bg-[#F4E7C5]/70
          disabled:cursor-not-allowed
          disabled:opacity-40
          dark:text-[#D6B56D]
          dark:hover:bg-[#F4E7C5]/10"
          >
            Bỏ chọn
          </button>

          <button
            type="button"
            onClick={selectAll}
            disabled={submitting || templates.length === 0}
            className="rounded-xl
          bg-[#6F8F72]/12 px-3 py-2
          text-[10px] font-black uppercase
          text-[#6F8F72]
          transition-all
          hover:bg-[#6F8F72]
          hover:text-[#FFF4D8]
          disabled:cursor-not-allowed
          disabled:opacity-40"
          >
            Chọn tất cả
          </button>
        </div>
      </div>

      {/* Nội dung */}
      <div className="relative z-10 p-5 sm:p-6">
        {loading ? (
          <div className="flex min-h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#D6B56D]/40 border-t-[#C86B3C]" />
          </div>
        ) : templates.length === 0 ? (
          <div className="flex min-h-52 flex-col items-center justify-center text-center">
            <Sparkles size={32} className="text-[#D6B56D]" />

            <p className="mt-3 text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
              Chưa có danh mục đề xuất
            </p>

            <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/50">
              Quản trị viên chưa thiết lập danh mục mẫu.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <TemplateSection
              title="Danh mục chi tiêu"
              templates={groupedTemplates.expense}
              selectedIds={selectedIds}
              expandedIds={expandedIds}
              onToggleExpand={toggleExpand}
              onToggleRoot={toggleRoot}
              onToggleChild={toggleChild}
            />

            <TemplateSection
              title="Danh mục thu nhập"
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
        className="relative z-10 flex flex-col-reverse gap-3
      border-t border-[#D6B56D]/35
      bg-[#F4E7C5]/35
      p-5
      dark:border-[#F4E7C5]/10
      dark:bg-[#F4E7C5]/5
      sm:flex-row sm:justify-end"
      >
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-2xl
        bg-[#F4E7C5]/75
        px-7 py-3.5
        text-xs font-black uppercase
        text-[#7A6F45]
        transition-all
        hover:bg-[#E7C87D]/55
        active:scale-95
        disabled:cursor-not-allowed
        disabled:opacity-50
        dark:bg-[#F4E7C5]/10
        dark:text-[#D6B56D]"
        >
          Để sau
        </button>

        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={submitting || loading || selectedIds.size === 0}
          className="rounded-2xl
        bg-[#C86B3C]
        px-8 py-3.5
        text-xs font-black uppercase
        text-[#FFF4D8]
        shadow-[0_14px_32px_rgba(200,107,60,0.2)]
        transition-all
        hover:bg-[#9F4D2E]
        active:scale-95
        disabled:cursor-not-allowed
        disabled:opacity-50"
        >
          {submitting ? "Đang thêm..." : `Xác nhận (${selectedIds.size})`}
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
  return (
    <section>
      <h3 className="mb-3 text-sm font-black uppercase text-[#263B2B] dark:text-[#F4E7C5]">
        {title}
      </h3>

      <div className="space-y-3">
        {templates.map((root) => {
          const expanded = expandedIds.has(root.id);

          return (
            <div
              key={root.id}
              className="overflow-hidden rounded-2xl border border-[#D6B56D]/35 bg-[#FFF9E8] dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5"
            >
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() => onToggleExpand(root.id)}
                  className="text-[#7A6F45]"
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
                <div className="space-y-2 border-t border-[#D6B56D]/25 px-4 py-3 dark:border-[#F4E7C5]/10">
                  {root.children.map((child) => (
                    <div
                      key={child.id}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 ${
                        child.isFallback
                          ? "border border-dashed border-[#D6B56D]/45 bg-[#D6B56D]/10"
                          : "bg-[#F4E7C5]/50 dark:bg-[#F4E7C5]/5"
                      }`}
                    >
                      {child.isFallback ? (
                        <div
                          className="flex h-5 w-5 shrink-0 items-center justify-center
        rounded-md border border-[#D6B56D]
        bg-[#D6B56D]/20
        text-[#9F7A2F]"
                          title="Danh mục này được tự động thêm"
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
                          className="shrink-0 rounded-full
                            bg-[#D6B56D]/20 px-2 py-1
                            text-[8px] font-black uppercase
                            text-[#9F7A2F]"
                        >
                          Tự động thêm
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
          ? "border-[#6F8F72] bg-[#6F8F72] text-white"
          : "border-[#BFA66A] bg-transparent"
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
          backgroundColor: `${template.color}20`,
        }}
      >
        <DynamicIcon
          name={template.icon}
          size={small ? 15 : 18}
          color={template.color}
        />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
            {template.name}
          </p>

          {template.type === EXPENSE_TYPE && (
            <span
              className={`rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wide ${getSpendingPriorityClass(
                template.spendingPriority,
              )}`}
            >
              {getSpendingPriorityLabel(template.spendingPriority)}
            </span>
          )}
        </div>

        {template.description && (
          <p className="mt-0.5 line-clamp-1 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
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
