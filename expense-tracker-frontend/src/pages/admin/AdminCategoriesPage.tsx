import { fillText, getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Edit2,
  Eye,
  FolderTree,
  Grid3X3,
  List,
  Plus,
  Power,
  RotateCcw,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";

import Layout from "../Layout";
import LayoutSkeleton from "../LayoutSkeleton";
import SearchInput from "../../components/Base/SearchInput";
import ConfirmModal from "../../components/Base/Modal";
import { DynamicIcon } from "../../components/Base/DynamicIcon";
import { useTranslation } from "../../hook/useTranslation";

import AdminCategoryModal from "../../components/Admin/AdminCategoryModal";
import AdminCategoryDetailModal from "../../components/Admin/AdminCategoryDetailModal";

import type {
  AdminCategoryTemplate,
  CreateCategoryTemplatePayload,
  UpdateCategoryTemplatePayload,
} from "../../types/admin";

import {
  createAdminCategoryTemplate,
  deactivateAdminCategoryTemplate,
  deleteAdminCategoryTemplate,
  getAdminCategoryTemplateById,
  getAdminCategoryTemplates,
  restoreAdminCategoryTemplate,
  updateAdminCategoryTemplate,
} from "../../services/admin/adminCategoryService";
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

type ViewMode = "grid" | "list";

interface DeactivateTarget {
  template: AdminCategoryTemplate;
}

const CATEGORY_TYPE_EXPENSE = 1;
const CATEGORY_TYPE_INCOME = 2;

export default function AdminCategoriesPage() {
  const { t } = useTranslation();

  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const [templates, setTemplates] = useState<AdminCategoryTemplate[]>([]);
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] =
    useState<AdminCategoryTemplate | null>(null);
  const [creatingUnderParent, setCreatingUnderParent] =
    useState<AdminCategoryTemplate | null>(null);

  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [templateDetail, setTemplateDetail] =
    useState<AdminCategoryTemplate | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<AdminCategoryTemplate | null>(null);

  const [deactivateTarget, setDeactivateTarget] =
    useState<DeactivateTarget | null>(null);

  const [expandedTemplateIds, setExpandedTemplateIds] = useState<Set<number>>(
    new Set(),
  );

  const fetchTemplates = useCallback(async () => {
    setLoading(true);

    try {
      const response = await getAdminCategoryTemplates(
        search.trim() || undefined,
        includeInactive,
      );

      setTemplates(response);

      setExpandedTemplateIds((previous) => {
        if (previous.size > 0) {
          return previous;
        }

        return new Set(
          response
            .filter((template) => template.children.length > 0)
            .map((template) => template.id),
        );
      });
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, getT().admin.couldNotLoadTheTemplateCategories));
    } finally {
      setLoading(false);
    }
  }, [search, includeInactive]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void fetchTemplates();
    }, 300);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [fetchTemplates]);

  const displayedTemplates = useMemo(() => templates, [templates]);

  const openCreateRootModal = () => {
    setEditingTemplate(null);
    setCreatingUnderParent(null);
    setIsModalOpen(true);
  };

  const openCreateChildModal = (parent: AdminCategoryTemplate) => {
    if (!parent.isActive) {
      toast.error(
        t.admin.youCannotAddASubcategoryTo,
      );
      return;
    }

    setEditingTemplate(null);
    setCreatingUnderParent(parent);
    setIsModalOpen(true);
  };

  const openEditModal = (template: AdminCategoryTemplate) => {
    setCreatingUnderParent(null);
    setEditingTemplate(template);
    setIsModalOpen(true);
  };

  const closeTemplateModal = () => {
    setIsModalOpen(false);
    setEditingTemplate(null);
    setCreatingUnderParent(null);
  };

  const openDetailModal = async (template: AdminCategoryTemplate) => {
    setIsDetailOpen(true);
    setDetailLoading(true);
    setTemplateDetail(null);

    try {
      const detail = await getAdminCategoryTemplateById(template.id);
      setTemplateDetail(detail);
    } catch (error) {
      console.error(error);
      toast.error(
        getErrorMessage(error, t.admin.couldNotLoadTheTemplateCategory),
      );
      setIsDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (
    payload: CreateCategoryTemplatePayload | UpdateCategoryTemplatePayload,
    id?: number,
  ) => {
    if (id) {
      await updateAdminCategoryTemplate(
        id,
        payload as UpdateCategoryTemplatePayload,
      );
      toast.success(t.admin.templateCategoryUpdated);
    } else {
      await createAdminCategoryTemplate(
        payload as CreateCategoryTemplatePayload,
      );
      toast.success(t.admin.templateCategoryCreated);
    }

    closeTemplateModal();
    await fetchTemplates();
  };

  const confirmDeactivate = async () => {
    if (!deactivateTarget) {
      return;
    }

    try {
      await deactivateAdminCategoryTemplate(deactivateTarget.template.id);

      toast.success(t.admin.theTemplateCategoryIsNoLonger);
      setDeactivateTarget(null);
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(
        getErrorMessage(error, t.admin.couldNotStopSuggestingTheTemplate),
      );
    }
  };

  const handleRestore = async (template: AdminCategoryTemplate) => {
    try {
      await restoreAdminCategoryTemplate(template.id);
      toast.success(t.admin.templateCategoryRestored);
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, t.admin.couldNotRestoreTheTemplateCategory));
    }
  };

  const handleDelete = (template: AdminCategoryTemplate) => {
    if (template.isActive) {
      toast.error(t.admin.stopSuggestingTheTemplateCategoryBefore);
      return;
    }

    setDeleteTarget(template);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    try {
      await deleteAdminCategoryTemplate(deleteTarget.id);

      toast.success(t.admin.templateCategoryDeleted);
      setDeleteTarget(null);
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, t.admin.couldNotDeleteTheTemplateCategory));
    }
  };

  const toggleExpanded = (templateId: number) => {
    setExpandedTemplateIds((previous) => {
      const next = new Set(previous);

      if (next.has(templateId)) {
        next.delete(templateId);
      } else {
        next.add(templateId);
      }

      return next;
    });
  };

  const renderActions = (
    template: AdminCategoryTemplate,
    parent?: AdminCategoryTemplate,
  ) => {
    const parentInactive = parent && !parent.isActive;

    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => void openDetailModal(template)}
          className="p-2 rounded-xl text-muted hover:bg-primary-strong hover:text-on-primary transition-all"
          title={t.account.viewDetails}
        >
          <Eye size={15} />
        </button>

        <button
          type="button"
          onClick={() => openEditModal(template)}
          className="p-2 rounded-xl text-muted hover:bg-subtle hover:text-ink transition-all"
          title={t.common.edit2}
        >
          <Edit2 size={15} />
        </button>

        {template.isActive ? (
          <button
            type="button"
            onClick={() =>
              setDeactivateTarget({
                template,
              })
            }
            className="p-2 rounded-xl text-muted hover:bg-primary-strong hover:text-on-primary transition-all"
            title={t.admin.stopSuggesting}
          >
            <Power size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleRestore(template)}
            disabled={Boolean(parentInactive)}
            className={`p-2 rounded-xl transition-all  ${
              parentInactive
                ? "text-muted cursor-not-allowed"
                : "text-muted hover:bg-subtle hover:text-ink"
            }`}
            title={
              parentInactive ? t.admin.restoreTheParentCategoryFirst : t.category.restore
            }
          >
            <RotateCcw size={15} />
          </button>
        )}

        <button
          type="button"
          onClick={() => handleDelete(template)}
          disabled={template.isActive}
          className={`p-2 rounded-xl transition-all  ${
            template.isActive
              ? "text-muted cursor-not-allowed"
              : "text-danger hover:bg-danger-soft"
          }`}
          title={
            template.isActive
              ? t.admin.stopSuggestingItBeforeDeleting
              : t.admin.deleteTemplateCategory
          }
        >
          <Trash2 size={15} />
        </button>
      </div>
    );
  };

  const renderChild = (
    child: AdminCategoryTemplate,
    parent: AdminCategoryTemplate,
  ) => {
    return (
      <div
        key={child.id}
        className={`rounded-lg border p-3 transition-all ${
          child.isActive
            ? "border-line bg-surface  "
            : "border-line bg-subtle opacity-65  "
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-line"
              style={{
                backgroundColor: "rgb(var(--primary-soft))",
              }}
            >
              <DynamicIcon name={child.icon} size={17} color="rgb(var(--primary))" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <p className="text-sm font-semibold text-ink truncate">
                  {child.name}
                </p>

                {child.isFallback && (
                  <span className="px-2 py-0.5 rounded-full bg-subtle text-muted text-xs font-semibold">
                    Fallback
                  </span>
                )}

                {child.type === CATEGORY_TYPE_EXPENSE && (
                  <SpendingPriorityBadge value={child.spendingPriority} />
                )}
              </div>
            </div>
          </div>

          {renderActions(child, parent)}
        </div>

        {child.description && (
          <p className="mt-3 text-sm font-medium leading-relaxed text-muted line-clamp-2">
            {child.description}
          </p>
        )}
      </div>
    );
  };

  const renderTemplateCard = (template: AdminCategoryTemplate) => {
    const expanded = expandedTemplateIds.has(template.id);
    const hasChildren = template.children.length > 0;

    return (
      <article
        key={template.id}
        className={`group relative overflow-hidden rounded-xl
        border p-5 
        transition-all duration-300 ${
          template.isActive
            ? "border-line bg-surface  "
            : "border-line bg-subtle opacity-75  "
        }`}
      >

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border border-line"
              style={{
                backgroundColor: "rgb(var(--primary-soft))",
              }}
            >
              <DynamicIcon
                name={template.icon}
                size={20}
                color="rgb(var(--primary))"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-lg font-semibold text-ink truncate">
                  {template.name}
                </p>

                <CategoryTypeBadge type={template.type} />

                {template.type === CATEGORY_TYPE_EXPENSE && (
                  <SpendingPriorityBadge value={template.spendingPriority} />
                )}

                <StatusBadge active={template.isActive} />
              </div>
            </div>
          </div>

          {renderActions(template)}
        </div>

        <div className="relative z-10 mt-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => toggleExpanded(template.id)}
            disabled={!hasChildren}
            className={`inline-flex items-center gap-2 text-sm font-medium ${
              hasChildren
                ? "text-muted hover:text-primary"
                : "text-muted cursor-default"
            }`}
          >
            {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}

            <FolderTree size={15} />

            {hasChildren
              ? fillText(t.admin.subcategories, template.children.length)
              : t.admin.standaloneCategory}
          </button>

          <button
            type="button"
            onClick={() => openCreateChildModal(template)}
            disabled={!template.isActive}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium   transition-all ${
              template.isActive
                ? "bg-primary-soft text-muted hover:bg-subtle hover:text-ink"
                : "bg-subtle text-muted cursor-not-allowed"
            }`}
          >
            <Plus size={13} strokeWidth={3} />
            {t.category.addChild}
          </button>
        </div>

        {hasChildren && expanded && (
          <div className="relative z-10 mt-4 space-y-2 border-t border-line pt-4">
            {template.children
              .slice()
              .sort(
                (first, second) =>
                  first.sortOrder - second.sortOrder ||
                  first.name.localeCompare(second.name),
              )
              .map((child) => renderChild(child, template))}
          </div>
        )}
      </article>
    );
  };

  return (
    <Layout mode="admin">
      <div
        className={`relative h-full w-full overflow-x-hidden pb-2 pr-1 scroll-smooth ${
          isDetailOpen ? "overflow-hidden" : "overflow-y-auto"
        }`}
      >
        <div className="space-y-4">
          <section className="relative overflow-hidden">
            <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row gap-3 flex-1">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={t.common.search}
                  className="flex-1 min-w-0 max-w-sm"
                />

                <label className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-line bg-surface cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(event) =>
                      setIncludeInactive(event.target.checked)
                    }
                    className="accent-primary"
                  />

                  <span className="text-sm font-medium text-muted">
                    {t.admin.showStoppedCategories}
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={openCreateRootModal}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-primary hover:bg-primary-strong text-on-primary font-semibold text-xs transition-all"
                >
                  <Plus size={16} strokeWidth={3} />
                  {t.admin.addTemplateCategory}
                </button>

                <div className="flex p-1 rounded-lg bg-subtle border border-line">
                  <ViewModeButton
                    active={viewMode === "grid"}
                    onClick={() => setViewMode("grid")}
                    icon={<Grid3X3 size={14} />}
                    label={t.admin.grid}
                  />

                  <ViewModeButton
                    active={viewMode === "list"}
                    onClick={() => setViewMode("list")}
                    icon={<List size={14} />}
                    label={t.admin.list}
                  />
                </div>
              </div>
            </div>
          </section>

          {loading ? (
            <LayoutSkeleton bare />
          ) : (
            <section>
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 xl:grid-cols-2 gap-4"
                    : "flex flex-col gap-3"
                }
              >
                {displayedTemplates.map(renderTemplateCard)}

                {displayedTemplates.length === 0 && (
                  <div className="col-span-full p-10 text-center rounded-xl border border-line bg-surface text-muted font-semibold">
                    {t.admin.noTemplateCategoriesFound}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <AdminCategoryModal
          isOpen={isModalOpen}
          onClose={closeTemplateModal}
          initialData={editingTemplate}
          parentTemplate={creatingUnderParent}
          title={
            editingTemplate
              ? t.admin.editTemplateCategory
              : creatingUnderParent
                ? fillText(t.common.addASubcategoryTo, creatingUnderParent.name)
                : t.admin.createTemplateCategory
          }
          submitText={editingTemplate ? t.common.update : t.common.createCategory}
          onSubmit={handleSubmit}
        />

        <AdminCategoryDetailModal
          isOpen={isDetailOpen}
          data={templateDetail}
          loading={detailLoading}
          onClose={() => {
            setIsDetailOpen(false);
            setTemplateDetail(null);
          }}
          onEdit={() => {
            if (!templateDetail) {
              return;
            }

            setIsDetailOpen(false);
            openEditModal(templateDetail);
          }}
        />

        <ConfirmModal
          isOpen={Boolean(deactivateTarget)}
          onClose={() => setDeactivateTarget(null)}
          onConfirm={confirmDeactivate}
          title={t.admin.stopSuggestingCategory}
          description={
            deactivateTarget
              ? fillText(t.admin.stopSuggestingTheCategoryCategoriesThat, deactivateTarget.template.name)
              : ""
          }
          confirmText={t.admin.stopSuggesting}
          cancelText={t.common.cancel2}
          variant="primary"
        />

        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title={t.admin.deleteTemplateCategory}
          description={
            deleteTarget
              ? fillText(t.admin.permanentlyDeleteTheTemplateCategory, deleteTarget.name, deleteTarget.parentTemplateId === null
                    ? t.admin.allOfItsSubcategoriesWillBe
                    : "")
              : ""
          }
          confirmText={t.common.delete2}
          cancelText={t.common.cancel2}
          variant="danger"
        />
      </div>
    </Layout>
  );
}

function CategoryTypeBadge({ type }: { type: number }) {
  const { t } = useTranslation();
  if (type === CATEGORY_TYPE_EXPENSE) {
    return (
      <span className="px-2.5 py-1 rounded-full bg-primary-soft text-primary text-xs font-semibold">
        {t.common.expense}
      </span>
    );
  }

  if (type === CATEGORY_TYPE_INCOME) {
    return (
      <span className="px-2.5 py-1 rounded-full bg-primary-soft text-muted text-xs font-semibold">
        {t.common.income}
      </span>
    );
  }

  return (
    <span className="px-2.5 py-1 rounded-full bg-gray-500/10 text-muted text-xs font-semibold">
      {t.admin.unknown}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  const { t } = useTranslation();
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-xs font-semibold   ${
        active
          ? "bg-primary-soft text-muted"
          : "bg-subtle text-muted"
      }`}
    >
      {active ? t.admin.suggested : t.admin.stopped}
    </span>
  );
}

interface ViewModeButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

function ViewModeButton({ active, onClick, icon, label }: ViewModeButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-medium   transition-all ${
        active
          ? "bg-primary text-on-primary  "
          : "text-muted hover:text-primary"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function SpendingPriorityBadge({
  value,
}: {
  value?: SpendingPriorityValue | null;
}) {
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-xs font-semibold   ${getSpendingPriorityClass(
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
