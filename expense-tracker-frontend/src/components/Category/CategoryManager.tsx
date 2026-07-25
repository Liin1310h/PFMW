import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Archive,
  Edit2,
  Eye,
  EyeOff,
  FolderTree,
  LayoutGrid,
  List,
  Plus,
  PlusCircle,
  Trash2,
  RotateCcw,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  addCategoryChildren,
  archiveCategory,
  changeCategory,
  createCategory,
  deleteCategory,
  getCategories,
  restoreCategory,
} from "../../services/categoriesService";

import type { Category } from "../../types/category";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

import { DynamicIcon } from "../Base/DynamicIcon";
import AddCategoryModal from "./AddCategoryModal";
import SearchInput from "../Base/SearchInput";
import ConfirmModal from "../Base/Modal";

import { useTranslation } from "../../hook/useTranslation";
import { getErrorMessage } from "../../utils/getErrorMessage";
import InitialCategorySetupModal from "./InitialCategorySetupModal";

interface CategoryNode extends Category {
  children: CategoryNode[];
}

export default function CategoryManager() {
  const { t } = useTranslation();

  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");

  const [includeArchived, setIncludeArchived] = useState(false);

  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const [isModalOpen, setIsModalOpen] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<Category | null>(
    null,
  );

  const [parentCategory, setParentCategory] = useState<Category | null>(null);

  const [restoreTarget, setRestoreTarget] = useState<Category | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const [restoring, setRestoring] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [canInitializeFromTemplates, setCanInitializeFromTemplates] =
    useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const data = await getCategories(includeArchived);
      const normalizedData = Array.isArray(data) ? data : [];

      setCategories(normalizedData);

      if (includeArchived) {
        const hasAnyCategory = normalizedData.length > 0;

        setCanInitializeFromTemplates(!hasAnyCategory);
        setShowInitialSetup(!hasAnyCategory);
      } else if (normalizedData.length > 0) {
        /*
         * Đã có danh mục đang hoạt động thì chắc chắn
         * không còn được phép khởi tạo từ template.
         */
        setCanInitializeFromTemplates(false);
        setShowInitialSetup(false);
      } else {
        /*
         * Nếu không có danh mục đang hoạt động, kiểm tra thêm danh mục lưu trữ.
         * Chỉ cho phép khởi tạo khi người dùng thực sự chưa có danh mục nào.
         */
        const allCategories = await getCategories(true);
        const normalizedAllCategories = Array.isArray(allCategories)
          ? allCategories
          : [];

        const hasAnyCategory = normalizedAllCategories.length > 0;

        setCanInitializeFromTemplates(!hasAnyCategory);
        setShowInitialSetup(!hasAnyCategory);
      }
    } catch (error) {
      console.error("Load categories error:", error);

      toast.error("Không thể tải danh sách danh mục.");

      setCategories([]);
      setCanInitializeFromTemplates(false);
      setShowInitialSetup(false);
    } finally {
      setLoading(false);
    }
  }, [includeArchived]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryTree = useMemo(
    () => buildCategoryTree(categories),
    [categories],
  );

  const filteredCategoryTree = useMemo(
    () => filterCategoryTree(categoryTree, searchTerm),
    [categoryTree, searchTerm],
  );

  const openCreateRootModal = () => {
    setSelectedCategory(null);
    setParentCategory(null);
    setIsModalOpen(true);
  };

  const openCreateChildModal = (category: Category) => {
    if (category.parentCategoryId !== null) {
      toast.error("Hệ thống chỉ hỗ trợ tối đa hai cấp danh mục.");
      return;
    }

    if (category.isArchived) {
      toast.error("Không thể thêm danh mục con vào danh mục đã lưu trữ.");
      return;
    }

    setSelectedCategory(null);
    setParentCategory(category);
    setIsModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    if (category.isFallback) {
      toast.error("Không thể chỉnh sửa danh mục dự phòng.");
      return;
    }

    if (category.isArchived) {
      toast.error("Không thể chỉnh sửa danh mục đã lưu trữ.");
      return;
    }

    setParentCategory(null);
    setSelectedCategory(category);
    setIsModalOpen(true);
  };

  const closeCategoryModal = () => {
    setIsModalOpen(false);
    setSelectedCategory(null);
    setParentCategory(null);
  };

  const confirmArchive = async () => {
    if (!archiveTarget) {
      return;
    }

    setArchiving(true);

    try {
      await archiveCategory(archiveTarget.id);

      toast.success("Đã lưu trữ danh mục.");

      setArchiveTarget(null);
      await loadData();
    } catch (error) {
      console.error("Archive category error:", error);

      toast.error(getErrorMessage(error, "Không thể lưu trữ danh mục."));
    } finally {
      setArchiving(false);
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget) {
      return;
    }

    setRestoring(true);

    try {
      await restoreCategory(restoreTarget.id);

      toast.success("Đã khôi phục danh mục.");

      setRestoreTarget(null);
      await loadData();
    } catch (error) {
      console.error("Restore category error:", error);

      toast.error(getErrorMessage(error, "Không thể khôi phục danh mục."));
    } finally {
      setRestoring(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);

    try {
      await deleteCategory(deleteTarget.id);

      toast.success("Đã xóa danh mục vĩnh viễn.");

      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error("Delete category error:", error);

      toast.error(getErrorMessage(error, "Không thể xóa danh mục."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
      <div className="w-full max-w-full space-y-6 animate-in fade-in duration-700">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 px-2">
          <div className="flex w-full items-center justify-between gap-3">
            <SearchInput
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder={t.common.search}
              className="flex-1 min-w-0 max-w-sm"
            />

            <div className="flex items-center gap-3 shrink-0">
              <div
                className="flex rounded-[1.2rem]
                border border-[#D6B56D]/35
                bg-[#F4E7C5]/70 p-1
                dark:border-[#F4E7C5]/10
                dark:bg-[#F4E7C5]/10"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title="Hiển thị dạng lưới"
                  className={`rounded-xl p-2.5 transition-all active:scale-95 ${
                    viewMode === "grid"
                      ? "bg-[#263B2B] text-[#F4E7C5] shadow-sm dark:bg-[#F4E7C5] dark:text-[#263B2B]"
                      : "text-[#6F8F72] hover:text-[#C86B3C] dark:text-[#D6B56D]"
                  }`}
                >
                  <LayoutGrid size={18} />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  title="Hiển thị dạng danh sách"
                  className={`rounded-xl p-2.5 transition-all active:scale-95 ${
                    viewMode === "list"
                      ? "bg-[#263B2B] text-[#F4E7C5] shadow-sm dark:bg-[#F4E7C5] dark:text-[#263B2B]"
                      : "text-[#6F8F72] hover:text-[#C86B3C] dark:text-[#D6B56D]"
                  }`}
                >
                  <List size={18} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIncludeArchived((current) => !current);
                }}
                aria-pressed={includeArchived}
                title={
                  includeArchived
                    ? "Ẩn danh mục đã lưu trữ"
                    : "Hiện danh mục đã lưu trữ"
                }
                className={`flex items-center gap-2 rounded-[1.2rem]
                border px-3.5 py-3
                text-[10px] font-black uppercase tracking-wide
                transition-all active:scale-95 ${
                  includeArchived
                    ? "border-[#D6B56D] bg-[#D6B56D] text-[#263B2B]"
                    : "border-[#D6B56D]/35 bg-[#F4E7C5]/70 text-[#6F8F72] hover:text-[#C86B3C] dark:border-[#F4E7C5]/10 dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
                }`}
              >
                {includeArchived ? <EyeOff size={17} /> : <Eye size={17} />}

                <span className="hidden xl:inline">
                  {includeArchived
                    ? "Ẩn danh mục lưu trữ"
                    : "Hiện danh mục lưu trữ"}
                </span>
              </button>

              {canInitializeFromTemplates && (
                <button
                  type="button"
                  onClick={() => setShowInitialSetup(true)}
                  className="rounded-2xl bg-[#6F8F72] px-5 py-3 text-xs font-black uppercase text-[#FFF4D8]"
                >
                  Chọn danh mục đề xuất
                </button>
              )}
              <button
                type="button"
                onClick={openCreateRootModal}
                title="Thêm danh mục gốc"
                className="rounded-[1.2rem]
                bg-[#C86B3C] p-3.5
                text-[#FFF4D8]
                shadow-[0_14px_32px_rgba(200,107,60,0.25)]
                transition-all hover:bg-[#9F4D2E]
                active:scale-95"
              >
                <Plus size={20} strokeWidth={3} />
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="py-20 text-center text-xs font-black uppercase text-[#6F8F72] animate-pulse dark:text-[#D6B56D]">
            Đang tải...
          </div>
        ) : showInitialSetup ? (
          <InitialCategorySetupModal
            isOpen
            onClose={() => {
              setShowInitialSetup(false);
            }}
            onSuccess={async () => {
              setShowInitialSetup(false);
              await loadData();
            }}
          />
        ) : filteredCategoryTree.length === 0 ? (
          <EmptyCategoryState includeArchived={includeArchived} />
        ) : (
          <div
            className={
              viewMode === "grid"
                ? "grid grid-cols-1 gap-5 px-1 md:grid-cols-2 xl:grid-cols-3"
                : "flex flex-col gap-4 px-1"
            }
          >
            {filteredCategoryTree.map((category) => (
              <CategoryGroupCard
                key={category.id}
                category={category}
                viewMode={viewMode}
                onEdit={openEditModal}
                onAddChild={openCreateChildModal}
                onRestore={setRestoreTarget}
                onArchive={setArchiveTarget}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}

        <AddCategoryModal
          isOpen={isModalOpen}
          onClose={closeCategoryModal}
          onSuccess={loadData}
          initialData={selectedCategory}
          parentCategory={parentCategory}
          onSubmit={async (payload, id) => {
            if (id) {
              await changeCategory(id, payload);

              return;
            }

            await createCategory(payload);
          }}
          onAddChildren={async (parentCategoryId, payload) => {
            await addCategoryChildren(parentCategoryId, payload);
          }}
        />

        <ConfirmModal
          isOpen={restoreTarget !== null}
          onClose={() => {
            if (restoring) {
              return;
            }

            setRestoreTarget(null);
          }}
          onConfirm={confirmRestore}
          title="Khôi phục danh mục"
          description={
            restoreTarget?.parentCategoryId === null
              ? "Danh mục sẽ xuất hiện trở lại và có thể được sử dụng khi tạo giao dịch mới."
              : "Danh mục con sẽ xuất hiện trở lại và có thể được sử dụng khi tạo giao dịch mới."
          }
          confirmText={restoring ? "Đang khôi phục..." : "Khôi phục"}
          cancelText={t.common.cancel}
          variant="primary"
        />

        <ConfirmModal
          isOpen={archiveTarget !== null}
          onClose={() => {
            if (archiving) {
              return;
            }

            setArchiveTarget(null);
          }}
          onConfirm={confirmArchive}
          title="Lưu trữ danh mục"
          description={
            archiveTarget?.parentCategoryId === null
              ? "Danh mục sẽ không còn xuất hiện khi tạo giao dịch mới. Các giao dịch, ngân sách và danh mục con liên quan vẫn được giữ lại."
              : "Danh mục sẽ không còn xuất hiện khi tạo giao dịch mới, nhưng toàn bộ dữ liệu lịch sử vẫn được bảo toàn."
          }
          confirmText={archiving ? "Đang lưu trữ..." : "Lưu trữ"}
          cancelText={t.common.cancel}
          variant="primary"
        />

        <ConfirmModal
          isOpen={deleteTarget !== null}
          onClose={() => {
            if (deleting) {
              return;
            }

            setDeleteTarget(null);
          }}
          onConfirm={confirmDelete}
          title="Xóa danh mục"
          description={
            deleteTarget?.parentCategoryId === null
              ? "Chỉ có thể xóa vĩnh viễn danh mục gốc chưa có giao dịch, ngân sách, ngân sách mặc định hoặc danh mục con liên quan."
              : "Chỉ có thể xóa vĩnh viễn danh mục chưa phát sinh giao dịch, ngân sách hoặc dữ liệu liên quan."
          }
          confirmText={deleting ? "Đang xóa..." : "Xóa vĩnh viễn"}
          cancelText={t.common.cancel}
          variant="danger"
        />
      </div>
    </div>
  );
}

interface CategoryGroupCardProps {
  category: CategoryNode;
  viewMode: "grid" | "list";
  onEdit: (category: Category) => void;
  onAddChild: (category: Category) => void;
  onRestore: (category: Category) => void;
  onArchive: (category: Category) => void;
  onDelete: (category: Category) => void;
}

function CategoryGroupCard({
  category,
  viewMode,
  onEdit,
  onAddChild,
  onRestore,
  onArchive,
  onDelete,
}: CategoryGroupCardProps) {
  return (
    <section
      className={`relative overflow-hidden
      border border-[#D6B56D]/40
      bg-[#FFF9E8]/90
      shadow-[0_14px_35px_rgba(38,59,43,0.06)]
      dark:border-[#F4E7C5]/10
      dark:bg-[#263B2B]/70 ${
        viewMode === "grid" ? "rounded-[2rem] p-5" : "rounded-[1.5rem] p-4"
      } ${category.isArchived ? "opacity-60" : ""}`}
    >
      <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-[#D6B56D]/14 blur-3xl" />

      <div className="relative z-10 flex items-start justify-between gap-4">
        <CategoryIdentity category={category} isRoot />

        <div className="flex shrink-0 gap-2">
          {!category.isArchived && (
            <button
              type="button"
              onClick={() => onAddChild(category)}
              title="Thêm danh mục con"
              className="rounded-xl bg-[#6F8F72]/12 p-2
              text-[#6F8F72] transition-all
              hover:bg-[#6F8F72] hover:text-[#FFF4D8]
              active:scale-95"
            >
              <PlusCircle size={14} />
            </button>
          )}

          {!category.isFallback && !category.isArchived && (
            <button
              type="button"
              onClick={() => onEdit(category)}
              title="Chỉnh sửa"
              className="rounded-xl bg-[#5F8A8B]/12 p-2
                text-[#5F8A8B] transition-all
                hover:bg-[#5F8A8B] hover:text-[#FFF4D8]
                active:scale-95"
            >
              <Edit2 size={14} />
            </button>
          )}

          {!category.isFallback && !category.isArchived && (
            <button
              type="button"
              onClick={() => onArchive(category)}
              title="Lưu trữ"
              className="rounded-xl bg-[#D6B56D]/18 p-2
              text-[#9F7A2F] transition-all
              hover:bg-[#D6B56D] hover:text-[#263B2B]
              active:scale-95"
            >
              <Archive size={14} />
            </button>
          )}

          {!category.isFallback && category.isArchived && (
            <button
              type="button"
              onClick={() => onRestore(category)}
              title="Khôi phục"
              className="rounded-xl bg-[#6F8F72]/14 p-2
              text-[#6F8F72] transition-all
              hover:bg-[#6F8F72] hover:text-[#FFF4D8]
              active:scale-95"
            >
              <RotateCcw size={14} />
            </button>
          )}

          {!category.isFallback && (
            <button
              type="button"
              onClick={() => onDelete(category)}
              title="Xóa vĩnh viễn"
              className="rounded-xl bg-[#C86B3C]/12 p-2
              text-[#C86B3C] transition-all
              hover:bg-[#C86B3C] hover:text-[#FFF4D8]
              active:scale-95"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {category.children.length > 0 ? (
        <div className="relative z-10 mt-4 space-y-2 border-t border-[#D6B56D]/25 pt-4 dark:border-[#F4E7C5]/10">
          <div className="mb-3 flex items-center gap-2 text-[#6F8F72] dark:text-[#D6B56D]">
            <FolderTree size={14} />

            <p className="text-[10px] font-black uppercase tracking-widest">
              {category.children.length} danh mục con
            </p>
          </div>

          {category.children.map((child) => (
            <ChildCategoryItem
              key={child.id}
              category={child}
              onEdit={onEdit}
              onRestore={onRestore}
              onArchive={onArchive}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <p className="relative z-10 mt-4 border-t border-[#D6B56D]/25 pt-4 text-xs font-semibold text-[#7A6F45]/70 dark:border-[#F4E7C5]/10 dark:text-[#F4E7C5]/45">
          Chưa có danh mục con.
        </p>
      )}
    </section>
  );
}

function ChildCategoryItem({
  category,
  onEdit,
  onRestore,
  onArchive,
  onDelete,
}: {
  category: Category;
  onEdit: (category: Category) => void;
  onRestore: (category: Category) => void;
  onArchive: (category: Category) => void;
  onDelete: (category: Category) => void;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl
      border border-[#D6B56D]/25
      bg-[#F4E7C5]/55 px-3 py-3
      dark:border-[#F4E7C5]/10
      dark:bg-[#F4E7C5]/5 ${category.isArchived ? "opacity-60" : ""}`}
    >
      <CategoryIdentity category={category} />

      <div className="flex shrink-0 gap-2">
        {!category.isFallback && !category.isArchived && (
          <button
            type="button"
            onClick={() => onEdit(category)}
            title="Chỉnh sửa"
            className="rounded-xl p-2 text-[#5F8A8B]
              transition-all hover:bg-[#5F8A8B]
              hover:text-[#FFF4D8]"
          >
            <Edit2 size={13} />
          </button>
        )}

        {!category.isFallback && category.isArchived && (
          <button
            type="button"
            onClick={() => onRestore(category)}
            title="Khôi phục"
            className="rounded-xl p-2 text-[#6F8F72]
            transition-all hover:bg-[#6F8F72]
            hover:text-[#FFF4D8]"
          >
            <RotateCcw size={13} />
          </button>
        )}

        {!category.isFallback && !category.isArchived && (
          <button
            type="button"
            onClick={() => onArchive(category)}
            title="Lưu trữ"
            className="rounded-xl p-2 text-[#9F7A2F]
            transition-all hover:bg-[#D6B56D]
            hover:text-[#263B2B]"
          >
            <Archive size={13} />
          </button>
        )}

        {!category.isFallback && (
          <button
            type="button"
            onClick={() => onDelete(category)}
            title="Xóa vĩnh viễn"
            className="rounded-xl p-2 text-[#C86B3C]
            transition-all hover:bg-[#C86B3C]
            hover:text-[#FFF4D8]"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

function CategoryIdentity({
  category,
  isRoot = false,
}: {
  category: Category;
  isRoot?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center rounded-2xl text-white ${
          isRoot ? "h-12 w-12" : "h-10 w-10"
        }`}
        style={{
          backgroundColor: category.color || "#6F8F72",
        }}
      >
        <DynamicIcon
          name={category.icon || "Tag"}
          size={isRoot ? 20 : 17}
          color="#FFFFFF"
        />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="truncate text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
            {category.name}
          </h4>

          {category.isFallback && (
            <span className="rounded-full bg-[#D6B56D]/20 px-2 py-0.5 text-[8px] font-black uppercase text-[#9F7A2F]">
              Khác
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span
            className={`text-[9px] font-black uppercase tracking-wider ${
              isExpenseCategory(category.type)
                ? "text-[#C86B3C]"
                : "text-[#6F8F72]"
            }`}
          >
            {isExpenseCategory(category.type) ? "Chi tiêu" : "Thu nhập"}
          </span>

          {isExpenseCategory(category.type) && (
            <span
              className={`rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wide ${getSpendingPriorityClass(
                category.spendingPriority,
              )}`}
            >
              {getSpendingPriorityLabel(category.spendingPriority)}
            </span>
          )}

          {category.isArchived && (
            <span className="text-[9px] font-black uppercase text-[#8B7A4B]">
              Đã lưu trữ
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyCategoryState({ includeArchived }: { includeArchived: boolean }) {
  return (
    <div className="col-span-full flex flex-col items-center gap-4 py-14 text-center">
      <div
        className="flex h-20 w-20 items-center justify-center rounded-full
        border border-[#D6B56D]/35
        bg-[#F4E7C5]/70
        text-[#6F8F72]
        dark:border-[#F4E7C5]/10
        dark:bg-[#F4E7C5]/10
        dark:text-[#D6B56D]"
      >
        <DynamicIcon name="Tag" size={38} color="currentColor" />
      </div>

      <div>
        <p className="text-sm font-black text-[#263B2B] dark:text-[#F4E7C5]">
          {includeArchived
            ? "Không tìm thấy danh mục nào"
            : "Không tìm thấy danh mục đang hoạt động"}
        </p>

        <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
          {includeArchived
            ? "Thử từ khóa khác hoặc thêm danh mục mới"
            : "Bật xem danh mục lưu trữ hoặc thêm danh mục mới"}
        </p>
      </div>
    </div>
  );
}

function buildCategoryTree(categories: Category[]): CategoryNode[] {
  const categoryMap = new Map<number, CategoryNode>();

  categories.forEach((category) => {
    categoryMap.set(category.id, {
      ...category,
      children: [],
    });
  });

  const roots: CategoryNode[] = [];

  categoryMap.forEach((category) => {
    if (
      category.parentCategoryId !== null &&
      categoryMap.has(category.parentCategoryId)
    ) {
      categoryMap.get(category.parentCategoryId)!.children.push(category);

      return;
    }

    roots.push(category);
  });

  const sortCategories = (items: CategoryNode[]) => {
    items.sort((first, second) => {
      if (first.isFallback !== second.isFallback) {
        return first.isFallback ? 1 : -1;
      }

      return first.name.localeCompare(second.name, "vi");
    });

    items.forEach((item) => {
      sortCategories(item.children);
    });
  };

  sortCategories(roots);

  return roots;
}

function filterCategoryTree(
  categories: CategoryNode[],
  searchTerm: string,
): CategoryNode[] {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase("vi");

  if (!normalizedSearch) {
    return categories;
  }

  return categories.flatMap((category) => {
    const filteredChildren = filterCategoryTree(
      category.children,
      normalizedSearch,
    );

    const matches =
      category.name.toLocaleLowerCase("vi").includes(normalizedSearch) ||
      category.description?.toLocaleLowerCase("vi").includes(normalizedSearch);

    if (!matches && filteredChildren.length === 0) {
      return [];
    }

    return [
      {
        ...category,
        children: matches ? category.children : filteredChildren,
      },
    ];
  });
}

function isExpenseCategory(type: Category["type"]): boolean {
  return type === 1;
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
