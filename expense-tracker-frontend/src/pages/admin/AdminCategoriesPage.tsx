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
      toast.error(getErrorMessage(error, "Không tải được danh mục mẫu."));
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
        "Không thể thêm danh mục con vào danh mục mẫu đã ngừng đề xuất.",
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
        getErrorMessage(error, "Không tải được chi tiết danh mục mẫu."),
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
      toast.success("Cập nhật danh mục mẫu thành công.");
    } else {
      await createAdminCategoryTemplate(
        payload as CreateCategoryTemplatePayload,
      );
      toast.success("Tạo danh mục mẫu thành công.");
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

      toast.success("Đã ngừng đề xuất danh mục mẫu.");
      setDeactivateTarget(null);
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(
        getErrorMessage(error, "Không thể ngừng đề xuất danh mục mẫu."),
      );
    }
  };

  const handleRestore = async (template: AdminCategoryTemplate) => {
    try {
      await restoreAdminCategoryTemplate(template.id);
      toast.success("Khôi phục danh mục mẫu thành công.");
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Không thể khôi phục danh mục mẫu."));
    }
  };

  const handleDelete = (template: AdminCategoryTemplate) => {
    if (template.isActive) {
      toast.error("Phải ngừng đề xuất danh mục mẫu trước khi xóa.");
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

      toast.success("Xóa danh mục mẫu thành công.");
      setDeleteTarget(null);
      await fetchTemplates();
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Không thể xóa danh mục mẫu."));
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
          className="p-2 rounded-xl text-[#7A6F45]
          hover:bg-[#7A6F45] hover:text-[#FFF4D8]
          transition-all active:scale-95"
          title="Xem chi tiết"
        >
          <Eye size={15} />
        </button>

        <button
          type="button"
          onClick={() => openEditModal(template)}
          className="p-2 rounded-xl text-[#5F8A8B]
          hover:bg-[#5F8A8B] hover:text-[#FFF4D8]
          transition-all active:scale-95"
          title="Chỉnh sửa"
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
            className="p-2 rounded-xl text-[#D18A2D]
            hover:bg-[#D18A2D] hover:text-[#FFF4D8]
            transition-all active:scale-95"
            title="Ngừng đề xuất"
          >
            <Power size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleRestore(template)}
            disabled={Boolean(parentInactive)}
            className={`p-2 rounded-xl transition-all active:scale-95 ${
              parentInactive
                ? "text-[#BFA66A]/40 cursor-not-allowed"
                : "text-[#6F8F72] hover:bg-[#6F8F72] hover:text-[#FFF4D8]"
            }`}
            title={
              parentInactive ? "Hãy khôi phục danh mục cha trước" : "Khôi phục"
            }
          >
            <RotateCcw size={15} />
          </button>
        )}

        <button
          type="button"
          onClick={() => handleDelete(template)}
          disabled={template.isActive}
          className={`p-2 rounded-xl transition-all active:scale-95 ${
            template.isActive
              ? "text-[#BFA66A]/40 cursor-not-allowed"
              : "text-[#C86B3C] hover:bg-[#C86B3C] hover:text-[#FFF4D8]"
          }`}
          title={
            template.isActive
              ? "Phải ngừng đề xuất trước khi xóa"
              : "Xóa danh mục mẫu"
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
        className={`rounded-2xl border p-3 transition-all ${
          child.isActive
            ? "border-[#D6B56D]/25 bg-[#FFF9E8]/70 dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/5"
            : "border-[#BFA66A]/20 bg-[#E8E2D1]/40 opacity-65 dark:border-[#F4E7C5]/5 dark:bg-black/10"
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[#D6B56D]/20"
              style={{
                backgroundColor: `${child.color}20`,
              }}
            >
              <DynamicIcon name={child.icon} size={17} color={child.color} />
            </div>

            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <p className="text-sm font-black text-[#263B2B] dark:text-[#F4E7C5] truncate">
                  {child.name}
                </p>

                {child.isFallback && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D6B56D]/20 text-[#9F7A2F] text-[9px] font-black uppercase tracking-wider">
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
          <p className="mt-3 text-xs font-semibold leading-relaxed text-[#7A6F45] dark:text-[#F4E7C5]/60 line-clamp-2">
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
        className={`group relative overflow-hidden rounded-[2rem]
        border p-5 shadow-[0_10px_28px_rgba(38,59,43,0.06)]
        transition-all duration-300 ${
          template.isActive
            ? "border-[#D6B56D]/35 bg-[#FFF9E8]/85 dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/65"
            : "border-[#BFA66A]/25 bg-[#E8E2D1]/55 opacity-75 dark:border-[#F4E7C5]/5 dark:bg-[#263B2B]/35"
        }`}
      >
        <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-[#D6B56D]/12 blur-3xl opacity-0 group-hover:opacity-100 transition-opacity" />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border border-[#D6B56D]/25"
              style={{
                backgroundColor: `${template.color}20`,
              }}
            >
              <DynamicIcon
                name={template.icon}
                size={20}
                color={template.color}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-lg font-black text-[#263B2B] dark:text-[#F4E7C5] truncate">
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
            className={`inline-flex items-center gap-2 text-xs font-black ${
              hasChildren
                ? "text-[#6F8F72] hover:text-[#C86B3C]"
                : "text-[#BFA66A]/60 cursor-default"
            }`}
          >
            {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}

            <FolderTree size={15} />

            {hasChildren
              ? `${template.children.length} danh mục con`
              : "Danh mục độc lập"}
          </button>

          <button
            type="button"
            onClick={() => openCreateChildModal(template)}
            disabled={!template.isActive}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
              template.isActive
                ? "bg-[#6F8F72]/15 text-[#6F8F72] hover:bg-[#6F8F72] hover:text-[#FFF4D8]"
                : "bg-[#BFA66A]/10 text-[#BFA66A]/50 cursor-not-allowed"
            }`}
          >
            <Plus size={13} strokeWidth={3} />
            Thêm danh mục con
          </button>
        </div>

        {hasChildren && expanded && (
          <div className="relative z-10 mt-4 space-y-2 border-t border-[#D6B56D]/20 pt-4">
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

                <label className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-[#D6B56D]/35 bg-[#FFF9E8]/80 dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/65 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(event) =>
                      setIncludeInactive(event.target.checked)
                    }
                    className="accent-[#C86B3C]"
                  />

                  <span className="text-xs font-black text-[#7A6F45] dark:text-[#F4E7C5]/70">
                    Hiện danh mục đã ngừng
                  </span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={openCreateRootModal}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-[#C86B3C] hover:bg-[#9F4D2E] text-[#FFF4D8] font-black text-xs uppercase tracking-widest shadow-[0_14px_32px_rgba(200,107,60,0.25)] transition-all active:scale-95"
                >
                  <Plus size={16} strokeWidth={3} />
                  Thêm danh mục mẫu
                </button>

                <div className="flex p-1 rounded-2xl bg-[#F4E7C5]/70 dark:bg-[#F4E7C5]/10 border border-[#D6B56D]/40 dark:border-[#F4E7C5]/10">
                  <ViewModeButton
                    active={viewMode === "grid"}
                    onClick={() => setViewMode("grid")}
                    icon={<Grid3X3 size={14} />}
                    label="Grid"
                  />

                  <ViewModeButton
                    active={viewMode === "list"}
                    onClick={() => setViewMode("list")}
                    icon={<List size={14} />}
                    label="List"
                  />
                </div>
              </div>
            </div>
          </section>

          {loading ? (
            <LayoutSkeleton />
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
                  <div className="col-span-full p-10 text-center rounded-[2rem] border border-[#D6B56D]/40 dark:border-[#F4E7C5]/10 bg-[#FFF9E8]/90 dark:bg-[#263B2B]/70 text-[#7A6F45] dark:text-[#F4E7C5]/60 font-black uppercase tracking-widest">
                    Không tìm thấy danh mục mẫu
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <AdminCategoryModal
          isOpen={isModalOpen}
          onClose={closeTemplateModal}
          onSuccess={fetchTemplates}
          initialData={editingTemplate}
          parentTemplate={creatingUnderParent}
          title={
            editingTemplate
              ? "Chỉnh sửa danh mục mẫu"
              : creatingUnderParent
                ? `Thêm danh mục con cho ${creatingUnderParent.name}`
                : "Tạo danh mục mẫu"
          }
          submitText={editingTemplate ? "CẬP NHẬT" : "TẠO DANH MỤC"}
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
          title="Ngừng đề xuất danh mục"
          description={
            deactivateTarget
              ? `Bạn có chắc muốn ngừng đề xuất danh mục "${deactivateTarget.template.name}" không? Các danh mục người dùng đã sao chép trước đó sẽ không bị ảnh hưởng.`
              : ""
          }
          confirmText="Ngừng đề xuất"
          cancelText="Hủy"
          variant="danger"
        />

        <ConfirmModal
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          title="Xóa danh mục mẫu"
          description={
            deleteTarget
              ? `Bạn có chắc muốn xóa vĩnh viễn danh mục mẫu "${deleteTarget.name}" không? ${
                  deleteTarget.parentTemplateId === null
                    ? "Toàn bộ danh mục con của nhóm này cũng sẽ bị xóa."
                    : ""
                }`
              : ""
          }
          confirmText="Xóa"
          cancelText="Hủy"
          variant="danger"
        />
      </div>
    </Layout>
  );
}

function CategoryTypeBadge({ type }: { type: number }) {
  if (type === CATEGORY_TYPE_EXPENSE) {
    return (
      <span className="px-2.5 py-1 rounded-full bg-[#C86B3C]/12 text-[#C86B3C] text-[9px] font-black uppercase tracking-wider">
        Chi tiêu
      </span>
    );
  }

  if (type === CATEGORY_TYPE_INCOME) {
    return (
      <span className="px-2.5 py-1 rounded-full bg-[#6F8F72]/15 text-[#6F8F72] text-[9px] font-black uppercase tracking-wider">
        Thu nhập
      </span>
    );
  }

  return (
    <span className="px-2.5 py-1 rounded-full bg-gray-500/10 text-gray-500 text-[9px] font-black uppercase tracking-wider">
      Không xác định
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
        active
          ? "bg-[#6F8F72]/15 text-[#6F8F72]"
          : "bg-[#BFA66A]/18 text-[#8B7645]"
      }`}
    >
      {active ? "Đang đề xuất" : "Đã ngừng"}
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
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
        active
          ? "bg-[#263B2B] text-[#F4E7C5] dark:bg-[#F4E7C5] dark:text-[#263B2B]"
          : "text-[#7A6F45] dark:text-[#D6B56D] hover:text-[#C86B3C]"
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
      className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${getSpendingPriorityClass(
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
