import { getT } from "../../utils/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Plus,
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

import AddCategoryModal from "./AddCategoryModal";
import { CategoryGroupCard, EmptyCategoryState } from "./CategoryCards";
import { buildCategoryTree, filterCategoryTree } from "./categoryTree";
import SearchInput from "../Base/SearchInput";
import ConfirmModal from "../Base/Modal";

import { useTranslation } from "../../hook/useTranslation";
import { getErrorMessage } from "../../utils/getErrorMessage";
import InitialCategorySetupModal from "./InitialCategorySetupModal";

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

      toast.error(getT().category.couldNotLoadTheCategories);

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
      toast.error(t.category.categoriesCanHaveTwoLevelsAt);
      return;
    }

    if (category.isArchived) {
      toast.error(t.category.youCannotAddASubcategoryTo);
      return;
    }

    setSelectedCategory(null);
    setParentCategory(category);
    setIsModalOpen(true);
  };

  const openEditModal = (category: Category) => {
    if (category.isFallback) {
      toast.error(t.category.youCannotEditTheFallbackCategory);
      return;
    }

    if (category.isArchived) {
      toast.error(t.category.youCannotEditAnArchivedCategory);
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

      toast.success(t.category.categoryArchived);

      setArchiveTarget(null);
      await loadData();
    } catch (error) {
      console.error("Archive category error:", error);

      toast.error(getErrorMessage(error, t.category.couldNotArchiveTheCategory));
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

      toast.success(t.category.categoryRestored);

      setRestoreTarget(null);
      await loadData();
    } catch (error) {
      console.error("Restore category error:", error);

      toast.error(getErrorMessage(error, t.category.couldNotRestoreTheCategory));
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

      toast.success(t.category.categoryPermanentlyDeleted);

      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error("Delete category error:", error);

      toast.error(getErrorMessage(error, t.category.couldNotDeleteTheCategory));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="relative h-full w-full overflow-y-auto overflow-x-hidden pb-2 pr-1 scroll-smooth">
      <div className="w-full max-w-full space-y-5">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder={t.common.search}
              className="w-full sm:max-w-sm"
            />

            <div className="flex shrink-0 flex-wrap items-center gap-3">
              {/* Điện thoại chỉ có một cột nên lưới và danh sách giống nhau */}
              <div
                className="hidden rounded-xl border border-line bg-subtle p-1 md:flex"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title={t.category.showAsGrid}
                  className={`rounded-xl p-2.5 transition-all  ${
                    viewMode === "grid"
                      ? "bg-primary text-on-primary   "
                      : "text-muted hover:text-primary "
                  }`}
                >
                  <LayoutGrid size={18} />
                </button>

                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  title={t.category.showAsList}
                  className={`rounded-xl p-2.5 transition-all  ${
                    viewMode === "list"
                      ? "bg-primary text-on-primary   "
                      : "text-muted hover:text-primary "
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
                    ? t.category.hideArchivedCategories
                    : t.category.showArchivedCategories
                }
                className={`flex items-center gap-2 rounded-xl
                border px-3.5 py-3
                text-sm font-medium  
                transition-all  ${
                  includeArchived
                    ? "border-line bg-primary-soft text-ink"
                    : "border-line bg-subtle text-muted hover:text-primary   "
                }`}
              >
                {includeArchived ? <EyeOff size={17} /> : <Eye size={17} />}

                {t.category.archived}
              </button>

              {canInitializeFromTemplates && (
                <button
                  type="button"
                  onClick={() => setShowInitialSetup(true)}
                  className="rounded-lg bg-primary px-5 py-3 text-sm font-medium text-on-primary"
                >
                  {t.category.chooseSuggestedCategories}
                </button>
              )}
              <button
                type="button"
                onClick={openCreateRootModal}
                title={t.category.addTopLevelCategory}
                className="btn-primary"
              >
                <Plus size={18} />
                {t.common.add}
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="py-20 text-center text-sm font-medium text-muted animate-pulse">
            {t.common.loading}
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
                ? "grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3"
                : "flex flex-col gap-2"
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
          onSubmit={async (payload) => {
            await createCategory(payload);
          }}
          onUpdate={async (id, payload) => {
            await changeCategory(id, payload);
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
          title={t.category.restoreCategory}
          description={
            restoreTarget?.parentCategoryId === null
              ? t.category.theCategoryWillAppearAgainAnd
              : t.category.theSubcategoryWillAppearAgainAnd
          }
          confirmText={restoring ? t.category.restoring : t.category.restore}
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
          title={t.category.archiveCategory}
          description={
            archiveTarget?.parentCategoryId === null
              ? t.category.theCategoryWillNoLongerAppear
              : t.category.theCategoryWillNoLongerAppear2
          }
          confirmText={archiving ? t.category.archiving : t.category.archive}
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
          title={t.category.deleteCategory}
          description={
            deleteTarget?.parentCategoryId === null
              ? t.category.onlyTopLevelCategoriesWithoutTransactions
              : t.category.onlyCategoriesWithoutTransactionsBudgetsOr
          }
          confirmText={deleting ? t.common.deleting : t.category.deleteForever}
          cancelText={t.common.cancel}
          variant="danger"
        />
      </div>
    </div>
  );
}
