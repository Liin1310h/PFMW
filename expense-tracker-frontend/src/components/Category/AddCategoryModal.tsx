import { useTranslation } from "../../hook/useTranslation";
import { fillText } from "../../utils/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  FolderTree,
  Layers3,
  Palette,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { HexColorPicker } from "react-colorful";
import toast from "react-hot-toast";

import { DynamicIcon } from "../Base/DynamicIcon";
import ModalPortal from "../Base/ModalPortal";

import { getCategoryTemplates } from "../../services/categoriesService";

import type {
  Category,
  CategoryTemplate,
  CategoryType,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  AddCategoryChildrenRequest,
} from "../../types/category";
import { getErrorMessage } from "../../utils/getErrorMessage";
import { FieldContainer, FieldLabel } from "./CategoryModalFields";
import {
  AVAILABLE_COLORS,
  AVAILABLE_ICONS,
  EXPENSE_TYPE,
  INCOME_TYPE,
  SPENDING_PRIORITY_OPTIONS,
  flattenTemplates,
} from "./categoryModalOptions";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

interface Props {
  isOpen: boolean;
  onClose: () => void;

  onSuccess?: () => void | Promise<void>;

  initialData?: Category | null;
  parentCategory?: Category | null;

  onSubmit: (payload: CreateCategoryRequest) => Promise<void>;

  /** Bắt buộc khi mở modal với initialData. */
  onUpdate?: (id: number, payload: UpdateCategoryRequest) => Promise<void>;

  onAddChildren: (
    parentCategoryId: number,
    payload: AddCategoryChildrenRequest,
  ) => Promise<void>;

  title?: string;
  submitText?: string;
}

export default function AddCategoryModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
  parentCategory,
  onSubmit,
  onUpdate,
  onAddChildren,
  title,
  submitText,
}: Props) {
  const { t } = useTranslation();
  const isEditing = Boolean(initialData);
  const isCreatingChild = !isEditing && Boolean(parentCategory);

  const [templates, setTemplates] = useState<CategoryTemplate[]>([]);

  const [templatesLoading, setTemplatesLoading] = useState(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(
    null,
  );

  const [name, setName] = useState("");
  const [type, setType] = useState<CategoryType>(EXPENSE_TYPE);

  const [selectedIcon, setSelectedIcon] = useState("Tag");

  const [selectedColor, setSelectedColor] = useState("#56488F");

  const [description, setDescription] = useState("");

  const [spendingPriority, setSpendingPriority] =
    useState<SpendingPriorityValue>(SpendingPriority.Essential);

  const [searchTerm, setSearchTerm] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showPicker, setShowPicker] = useState(false);

  const pickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (initialData) {
      setName(initialData.name);
      setType(initialData.type);
      setSelectedIcon(initialData.icon || "Tag");
      setSelectedColor(initialData.color || "#56488F");
      setDescription(initialData.description || "");

      setSpendingPriority(
        initialData.type === EXPENSE_TYPE
          ? (initialData.spendingPriority ?? SpendingPriority.Essential)
          : SpendingPriority.Essential,
      );
    } else {
      const initialType = parentCategory?.type ?? EXPENSE_TYPE;

      setName("");
      setType(initialType);

      setSelectedIcon(parentCategory?.icon || "Tag");

      setSelectedColor(parentCategory?.color || "#56488F");

      setDescription("");

      setSpendingPriority(
        initialType === EXPENSE_TYPE
          ? (parentCategory?.spendingPriority ?? SpendingPriority.Essential)
          : SpendingPriority.Essential,
      );
    }

    setSelectedTemplateId(null);
    setSearchTerm("");
    setShowPicker(false);
  }, [initialData, parentCategory, isOpen]);

  useEffect(() => {
    if (!isOpen || isEditing) {
      return;
    }

    let cancelled = false;

    const loadTemplates = async () => {
      setTemplatesLoading(true);

      try {
        const data = await getCategoryTemplates();

        if (!cancelled) {
          setTemplates(flattenTemplates(data ?? []));
        }
      } catch (error) {
        console.error("Load category templates error:", error);

        if (!cancelled) {
          setTemplates([]);
        }
      } finally {
        if (!cancelled) {
          setTemplatesLoading(false);
        }
      }
    };

    void loadTemplates();

    return () => {
      cancelled = true;
    };
  }, [isOpen, isEditing]);

  useEffect(() => {
    if (!showPicker) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(event.target as Node)
      ) {
        setShowPicker(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showPicker]);

  const filteredIcons = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return AVAILABLE_ICONS.filter((icon) =>
      icon.toLowerCase().includes(keyword),
    );
  }, [searchTerm]);

  const availableTemplates = useMemo(() => {
    return templates
      .filter(
        (template) =>
          template.isActive && !template.isFallback && template.type === type,
      )
      .filter((template) => {
        if (isCreatingChild) {
          return template.parentTemplateId !== null;
        }

        return template.parentTemplateId === null;
      })
      .sort(
        (first, second) =>
          first.sortOrder - second.sortOrder ||
          first.name.localeCompare(second.name, "vi"),
      );
  }, [templates, type, isCreatingChild]);

  const modalTitle =
    title ??
    (isEditing
      ? t.category.editCategory
      : isCreatingChild
        ? fillText(t.common.addASubcategoryTo, parentCategory?.name)
        : t.category.createCategory);

  const modalSubmitText = isSubmitting
    ? t.common.saving
    : (submitText ?? (isEditing ? t.common.update : t.common.createCategory));

  const handleTemplateChange = (templateId: number) => {
    if (!templateId) {
      setSelectedTemplateId(null);
      return;
    }

    const template = availableTemplates.find((item) => item.id === templateId);

    if (!template) {
      return;
    }

    setSelectedTemplateId(template.id);

    /*
     * Chỉ sao chép dữ liệu từ template.
     * UserCategory không giữ khóa ngoại đến
     * CategoryTemplate.
     */
    setName(template.name);
    setType(template.type);
    setSelectedIcon(template.icon || "Tag");
    setSelectedColor(template.color || "#56488F");
    setDescription(template.description || "");

    setSpendingPriority(
      template.type === EXPENSE_TYPE
        ? (template.spendingPriority ?? SpendingPriority.Essential)
        : SpendingPriority.Essential,
    );
  };

  const handleTypeChange = (nextType: CategoryType) => {
    if (isEditing || isCreatingChild) {
      return;
    }

    setType(nextType);
    setSelectedTemplateId(null);
    setSpendingPriority(SpendingPriority.Essential);
  };

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    onClose();
  };

  const handleSubmit = async () => {
    const normalizedName = name.trim();

    if (!normalizedName) {
      toast.error(t.category.enterACategoryName);
      return;
    }

    if (normalizedName.length > 100) {
      toast.error(t.common.theCategoryNameCannotBeLonger);
      return;
    }

    if (description.trim().length > 500) {
      toast.error(t.common.theDescriptionCannotBeLongerThan);
      return;
    }

    if (initialData?.isFallback) {
      toast.error(t.category.youCannotEditTheFallbackCategory);
      return;
    }

    setIsSubmitting(true);

    try {
      if (initialData) {
        const updatePayload: UpdateCategoryRequest = {
          name: normalizedName,
          icon: selectedIcon,
          color: selectedColor.toUpperCase(),
          description: description.trim() || null,
          spendingPriority:
            type === EXPENSE_TYPE
              ? spendingPriority
              : SpendingPriority.Essential,
        };

        await onUpdate?.(initialData.id, updatePayload);
      } else if (parentCategory) {
        const childPayload: AddCategoryChildrenRequest = {
          children: [
            {
              name: normalizedName,
              icon: selectedIcon,
              color: selectedColor.toUpperCase(),
              description: description.trim() || null,
              sortOrder: 0,
              spendingPriority:
                type === EXPENSE_TYPE
                  ? spendingPriority
                  : SpendingPriority.Essential,
            },
          ],
          moveExistingTransactionsToChildName: normalizedName,
        };

        await onAddChildren(parentCategory.id, childPayload);
      } else {
        const createPayload: CreateCategoryRequest = {
          name: normalizedName,
          type,
          parentCategoryId: null,
          icon: selectedIcon,
          color: selectedColor.toUpperCase(),
          description: description.trim() || null,
          spendingPriority:
            type === EXPENSE_TYPE
              ? spendingPriority
              : SpendingPriority.Essential,
        };

        await onSubmit(createPayload);
      }

      await onSuccess?.();
      handleClose();
    } catch (error) {
      console.error("Save category error:", error);

      toast.error(getErrorMessage(error, t.category.couldNotSaveTheCategory));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal onClose={handleClose}>
      <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-scrim p-6">
        <div
          className="relative w-full max-w-2xl max-h-[92vh] overflow-hidden rounded-t-xl md:rounded-xl bg-surface border border-line shadow-overlay md:"
        >


          {/* Header */}
          <div className="relative z-10 flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                {modalTitle}
              </h2>

              {parentCategory && !isEditing && (
                <p className="mt-1 text-sm font-medium text-muted">
                  {t.common.parentCategory} <strong>{parentCategory.name}</strong>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink transition-all hover:bg-subtle hover:text-ink disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          <div className="relative z-10 max-h-[calc(92vh-92px)] overflow-y-auto p-5 space-y-5 custom-scrollbar">
            {/* Preview */}
            <div
              className="relative overflow-hidden rounded-xl bg-primary-soft p-4 text-ink border border-line"
            >
              <div className="relative z-10 flex items-center gap-4">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: selectedColor,
                  }}
                >
                  <DynamicIcon name={selectedIcon} size={24} color="rgb(var(--on-primary))" />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xl font-semibold">
                      {name.trim() || t.common.categoryName}
                    </p>

                    <span
                      className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-muted"
                    >
                      {type === EXPENSE_TYPE ? t.common.expense : t.common.income}
                    </span>
                  </div>

                  {parentCategory && (
                    <p className="mt-1 text-sm font-medium text-muted">
                      {t.category.partOf} {parentCategory.name}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Template */}
            {!isEditing && (
              <FieldContainer>
                <FieldLabel
                  icon={<Sparkles size={13} />}
                  text={t.category.chooseATemplateCategory}
                />

                <select
                  value={selectedTemplateId ?? ""}
                  onChange={(event) =>
                    handleTemplateChange(Number(event.target.value))
                  }
                  disabled={templatesLoading}
                  className="mt-2 w-full rounded-lg border border-line bg-subtle px-4 py-3 text-sm font-medium text-ink outline-none disabled:opacity-50"
                >
                  <option value="">
                    {templatesLoading
                      ? t.category.loadingTemplateCategories
                      : t.category.doNotUseATemplate}
                  </option>

                  {availableTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </select>

                <p className="mt-2 px-2 text-sm font-medium text-muted">
                  {t.category.aTemplateOnlyFillsInThe}
                </p>
              </FieldContainer>
            )}

            {/* Type */}
            <FieldContainer>
              <FieldLabel icon={<Layers3 size={13} />} text={t.common.categoryType} />

              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleTypeChange(EXPENSE_TYPE)}
                  disabled={isEditing || isCreatingChild}
                  className={`rounded-lg border p-4 text-sm font-medium  transition-all ${
                    type === EXPENSE_TYPE
                      ? "border-primary bg-primary text-on-primary"
                      : "border-line bg-subtle text-muted"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {t.common.expense}
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange(INCOME_TYPE)}
                  disabled={isEditing || isCreatingChild}
                  className={`rounded-lg border p-4 text-sm font-medium  transition-all ${
                    type === INCOME_TYPE
                      ? "border-line bg-primary text-on-primary"
                      : "border-line bg-subtle text-muted"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  {t.common.income}
                </button>
              </div>

              {(isEditing || isCreatingChild) && (
                <p className="mt-2 px-2 text-sm font-medium text-muted">
                  {t.category.youCannotChangeTheTypeOf}
                </p>
              )}
            </FieldContainer>

            {type === EXPENSE_TYPE && (
              <FieldContainer>
                <FieldLabel
                  icon={<Layers3 size={13} />}
                  text={t.common.spendingPriority}
                />

                <div className="mt-3 grid grid-cols-2 gap-3">
                  {SPENDING_PRIORITY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSpendingPriority(option.value)}
                      className={`rounded-lg border p-3 text-left transition-all ${
                        spendingPriority === option.value
                          ? "border-primary bg-primary-soft"
                          : "border-line bg-subtle"
                      }`}
                    >
                      <p className="text-sm font-medium text-ink">
                        {option.label}
                      </p>

                      <p className="mt-1 text-sm font-medium text-muted">
                        {option.description}
                      </p>
                    </button>
                  ))}
                </div>

                {isCreatingChild && (
                  <p className="mt-2 px-2 text-sm font-medium text-muted">
                    {t.common.byDefaultThePriorityComesFrom}
                  </p>
                )}
              </FieldContainer>
            )}

            {/* Parent */}
            {(parentCategory || initialData?.parentCategoryId) && (
              <FieldContainer>
                <FieldLabel
                  icon={<FolderTree size={13} />}
                  text={t.common.parentCategory2}
                />

                <div className="mt-2 rounded-lg border border-line bg-subtle px-4 py-3">
                  <p className="font-medium text-ink">
                    {parentCategory?.name ??
                      fillText(t.category.category, initialData?.parentCategoryId)}
                  </p>

                  <p className="mt-1 text-sm font-medium text-muted">
                    {t.common.youCannotMoveACategoryTo}
                  </p>

                  {!initialData && parentCategory && (
                    <p className="mt-2 text-sm font-medium text-primary">
                      {t.category.ifTheParentCategoryAlreadyHas}
                    </p>
                  )}
                </div>
              </FieldContainer>
            )}

            {/* Name */}
            <FieldContainer>
              <FieldLabel text={t.common.categoryName} />

              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSelectedTemplateId(null);
                }}
                maxLength={100}
                placeholder={t.category.exampleFoodShopping}
                className="mt-1 w-full bg-transparent p-2 text-sm font-medium text-ink outline-none placeholder:text-muted"
              />
            </FieldContainer>

            {/* Color */}
            <FieldContainer>
              <div className="flex items-center justify-between">
                <FieldLabel icon={<Palette size={13} />} text={t.category.categoryColor} />

                <button
                  type="button"
                  onClick={() => setShowPicker((current) => !current)}
                  className="text-sm font-medium text-primary"
                >
                  {t.common.custom}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-8 gap-2">
                {AVAILABLE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`h-9 rounded-xl border-2 transition-all ${
                      selectedColor === color
                        ? "scale-110 border-primary "
                        : "border-transparent"
                    }`}
                    style={{
                      backgroundColor: color,
                    }}
                  />
                ))}
              </div>

              {showPicker && (
                <div
                  ref={pickerRef}
                  className="mt-4 rounded-xl border border-line bg-subtle p-4"
                >
                  <HexColorPicker
                    color={selectedColor}
                    onChange={setSelectedColor}
                    style={{
                      width: "100%",
                    }}
                  />
                </div>
              )}
            </FieldContainer>

            {/* Icon */}
            <FieldContainer>
              <FieldLabel icon={<Tag size={13} />} text={t.category.categoryIcon} />

              <div className="relative mt-3">
                <Search
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-primary"
                />

                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t.common.searchIcons}
                  className="w-full rounded-lg border border-line bg-surface py-3 pl-11 pr-4 text-sm font-medium text-ink outline-none"
                />
              </div>

              <div className="mt-3 grid max-h-64 grid-cols-5 gap-2 overflow-y-auto pr-1 sm:grid-cols-8 custom-scrollbar">
                {filteredIcons.map((icon) => {
                  const selected = selectedIcon === icon;

                  return (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setSelectedIcon(icon)}
                      className={`flex h-11 items-center justify-center rounded-xl border transition-all ${
                        selected
                          ? "border-primary bg-primary"
                          : "border-line bg-subtle"
                      }`}
                      title={icon}
                    >
                      <DynamicIcon
                        name={icon}
                        size={19}
                        color={selected ? "rgb(var(--on-primary))" : "rgb(var(--ink))"}
                      />
                    </button>
                  );
                })}
              </div>
            </FieldContainer>

            {/* Description */}
            <FieldContainer>
              <FieldLabel icon={<FileText size={13} />} text={t.common.description} />

              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder={t.category.shortDescriptionOfTheCategory}
                className="mt-3 w-full resize-none rounded-lg border border-line bg-subtle p-4 text-sm font-normal text-ink outline-none"
              />

              <p className="mt-1 text-right text-sm font-medium text-muted">
                {description.length}/500
              </p>
            </FieldContainer>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-4 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus size={17} strokeWidth={3} />

              {modalSubmitText}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
