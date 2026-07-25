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

  onSubmit: (
    payload: CreateCategoryRequest | UpdateCategoryRequest,
    id?: number,
  ) => Promise<void>;

  onAddChildren: (
    parentCategoryId: number,
    payload: AddCategoryChildrenRequest,
  ) => Promise<void>;

  title?: string;
  submitText?: string;
}

const EXPENSE_TYPE: CategoryType = 1;
const INCOME_TYPE: CategoryType = 2;

const AVAILABLE_ICONS = [
  "Utensils",
  "ShoppingBag",
  "Car",
  "Heart",
  "Home",
  "Gamepad",
  "Briefcase",
  "Gift",
  "Coffee",
  "Smartphone",
  "Music",
  "Camera",
  "Plane",
  "Dog",
  "Zap",
  "ShoppingBasket",
  "Dumbbell",
  "Stethoscope",
  "GraduationCap",
  "Baby",
  "Bicycle",
  "Bus",
  "Cookie",
  "Shirt",
  "User",
  "Settings",
  "Trophy",
  "Wallet",
  "Beer",
  "Pizza",
  "Tag",
  "Laptop",
  "Receipt",
  "Banknote",
  "CircleDollarSign",
  "House",
];

const SPENDING_PRIORITY_OPTIONS: Array<{
  value: SpendingPriorityValue;
  label: string;
  description: string;
}> = [
  {
    value: SpendingPriority.Mandatory,
    label: "Bắt buộc",
    description: "Khoản cần ưu tiên cao và khó cắt giảm.",
  },
  {
    value: SpendingPriority.Essential,
    label: "Thiết yếu",
    description: "Khoản cần thiết trong sinh hoạt thường ngày.",
  },
  {
    value: SpendingPriority.Flexible,
    label: "Linh hoạt",
    description: "Có thể điều chỉnh khi cần cân đối ngân sách.",
  },
  {
    value: SpendingPriority.Discretionary,
    label: "Tùy ý",
    description: "Có thể cắt giảm mà ít ảnh hưởng đến nhu cầu chính.",
  },
];

const AVAILABLE_COLORS = [
  "#C86B3C",
  "#6F8F72",
  "#D6B56D",
  "#5F8A8B",
  "#9F4D2E",
  "#BFA66A",
  "#7A6F45",
  "#E7C87D",
  "#263B2B",
  "#55745A",
  "#A65F3C",
  "#8B7A4B",
  "#4F6F52",
  "#B7825B",
  "#9C6B38",
  "#5E6E4A",
];

export default function AddCategoryModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
  parentCategory,
  onSubmit,
  onAddChildren,
  title,
  submitText,
}: Props) {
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

  const [selectedColor, setSelectedColor] = useState("#C86B3C");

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
      setSelectedColor(initialData.color || "#C86B3C");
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

      setSelectedColor(parentCategory?.color || "#C86B3C");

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
      ? "Chỉnh sửa danh mục"
      : isCreatingChild
        ? `Thêm danh mục con cho ${parentCategory?.name}`
        : "Tạo danh mục mới");

  const modalSubmitText = isSubmitting
    ? "ĐANG LƯU..."
    : (submitText ?? (isEditing ? "CẬP NHẬT" : "TẠO DANH MỤC"));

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
    setSelectedColor(template.color || "#C86B3C");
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
      toast.error("Vui lòng nhập tên danh mục.");
      return;
    }

    if (normalizedName.length > 100) {
      toast.error("Tên danh mục không được vượt quá 100 ký tự.");
      return;
    }

    if (description.trim().length > 500) {
      toast.error("Mô tả không được vượt quá 500 ký tự.");
      return;
    }

    if (initialData?.isFallback) {
      toast.error("Không thể chỉnh sửa danh mục dự phòng.");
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

        await onSubmit(updatePayload, initialData.id);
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

      toast.error(getErrorMessage(error, "Không thể lưu danh mục."));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#FFF4D8] dark:bg-[#1F2E24] backdrop-blur-md p-6">
        <div
          className="relative w-full max-w-2xl max-h-[92vh]
          overflow-hidden rounded-t-[2.5rem] md:rounded-[2rem]
          bg-[#FFF9E8] dark:bg-[#263B2B]
          border border-[#D6B56D]/50 dark:border-[#F4E7C5]/10
          shadow-[0_30px_90px_rgba(0,0,0,0.38)]
          animate-in slide-in-from-bottom-10 md:zoom-in-95"
        >
          <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#D6B56D]/22 blur-3xl" />

          <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#C86B3C]/16 blur-3xl" />

          {/* Header */}
          <div className="relative z-10 flex items-center justify-between border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
            <div>
              <h2 className="text-lg font-black uppercase text-[#263B2B] dark:text-[#F4E7C5]">
                {modalTitle}
              </h2>

              {parentCategory && !isEditing && (
                <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/55">
                  Danh mục cha: <strong>{parentCategory.name}</strong>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex h-10 w-10 items-center justify-center
              rounded-2xl bg-[#F4E7C5]/70
              text-[#263B2B]
              transition-all
              hover:bg-[#C86B3C]
              hover:text-[#FFF4D8]
              active:scale-95
              disabled:opacity-50
              dark:bg-[#F4E7C5]/10
              dark:text-[#F4E7C5]"
            >
              <X size={20} />
            </button>
          </div>

          <div className="relative z-10 max-h-[calc(92vh-92px)] overflow-y-auto p-5 space-y-5 custom-scrollbar">
            {/* Preview */}
            <div
              className="relative overflow-hidden rounded-[2rem]
              bg-[#263B2B] p-4 text-[#F4E7C5]
              border border-[#D6B56D]/30"
            >
              <div className="relative z-10 flex items-center gap-4">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: selectedColor,
                  }}
                >
                  <DynamicIcon name={selectedIcon} size={24} color="#FFF4D8" />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xl font-black">
                      {name.trim() || "Tên danh mục"}
                    </p>

                    <span
                      className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase ${
                        type === EXPENSE_TYPE
                          ? "bg-[#C86B3C]/25 text-[#FFD8C4]"
                          : "bg-[#6F8F72]/25 text-[#D5F0D7]"
                      }`}
                    >
                      {type === EXPENSE_TYPE ? "Chi tiêu" : "Thu nhập"}
                    </span>
                  </div>

                  {parentCategory && (
                    <p className="mt-1 text-xs font-semibold text-[#F4E7C5]/60">
                      Thuộc {parentCategory.name}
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
                  text="Chọn danh mục mẫu"
                />

                <select
                  value={selectedTemplateId ?? ""}
                  onChange={(event) =>
                    handleTemplateChange(Number(event.target.value))
                  }
                  disabled={templatesLoading}
                  className="mt-2 w-full rounded-2xl
                  border border-[#D6B56D]/35
                  bg-[#F4E7C5]/70
                  px-4 py-3
                  text-sm font-bold
                  text-[#263B2B]
                  outline-none
                  disabled:opacity-50
                  dark:bg-[#F4E7C5]/10
                  dark:text-[#F4E7C5]"
                >
                  <option value="">
                    {templatesLoading
                      ? "Đang tải danh mục mẫu..."
                      : "Không sử dụng mẫu"}
                  </option>

                  {availableTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </select>

                <p className="mt-2 px-2 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
                  Mẫu chỉ dùng để sao chép tên, biểu tượng, màu, mô tả và mức độ
                  ưu tiên. Danh mục của bạn vẫn hoàn toàn độc lập.
                </p>
              </FieldContainer>
            )}

            {/* Type */}
            <FieldContainer>
              <FieldLabel icon={<Layers3 size={13} />} text="Loại danh mục" />

              <div className="mt-3 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleTypeChange(EXPENSE_TYPE)}
                  disabled={isEditing || isCreatingChild}
                  className={`rounded-2xl border p-4 text-xs font-black uppercase transition-all ${
                    type === EXPENSE_TYPE
                      ? "border-[#C86B3C] bg-[#C86B3C] text-[#FFF4D8]"
                      : "border-[#D6B56D]/35 bg-[#F4E7C5]/60 text-[#7A6F45]"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  Chi tiêu
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange(INCOME_TYPE)}
                  disabled={isEditing || isCreatingChild}
                  className={`rounded-2xl border p-4 text-xs font-black uppercase transition-all ${
                    type === INCOME_TYPE
                      ? "border-[#6F8F72] bg-[#6F8F72] text-[#FFF4D8]"
                      : "border-[#D6B56D]/35 bg-[#F4E7C5]/60 text-[#7A6F45]"
                  } disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  Thu nhập
                </button>
              </div>

              {(isEditing || isCreatingChild) && (
                <p className="mt-2 px-2 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
                  Không thể thay đổi loại của danh mục sau khi tạo. Danh mục con
                  kế thừa loại từ danh mục cha.
                </p>
              )}
            </FieldContainer>

            {type === EXPENSE_TYPE && (
              <FieldContainer>
                <FieldLabel
                  icon={<Layers3 size={13} />}
                  text="Mức độ ưu tiên chi tiêu"
                />

                <div className="mt-3 grid grid-cols-2 gap-3">
                  {SPENDING_PRIORITY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setSpendingPriority(option.value)}
                      className={`rounded-2xl border p-3 text-left transition-all ${
                        spendingPriority === option.value
                          ? "border-[#C86B3C] bg-[#C86B3C]/12"
                          : "border-[#D6B56D]/35 bg-[#F4E7C5]/60"
                      }`}
                    >
                      <p className="text-xs font-black uppercase text-[#263B2B] dark:text-[#F4E7C5]">
                        {option.label}
                      </p>

                      <p className="mt-1 text-[10px] font-semibold text-[#7A6F45]/70 dark:text-[#F4E7C5]/50">
                        {option.description}
                      </p>
                    </button>
                  ))}
                </div>

                {isCreatingChild && (
                  <p className="mt-2 px-2 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
                    Mặc định kế thừa mức độ ưu tiên từ danh mục cha.
                  </p>
                )}
              </FieldContainer>
            )}

            {/* Parent */}
            {(parentCategory || initialData?.parentCategoryId) && (
              <FieldContainer>
                <FieldLabel
                  icon={<FolderTree size={13} />}
                  text="Danh mục cha"
                />

                <div className="mt-2 rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/55 px-4 py-3 dark:bg-[#F4E7C5]/10">
                  <p className="font-bold text-[#263B2B] dark:text-[#F4E7C5]">
                    {parentCategory?.name ??
                      `Danh mục #${initialData?.parentCategoryId}`}
                  </p>

                  <p className="mt-1 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
                    Không thể chuyển danh mục sang nhóm khác sau khi tạo.
                  </p>

                  {!initialData && parentCategory && (
                    <p className="mt-2 text-[10px] font-semibold text-[#C86B3C]/80">
                      Nếu danh mục cha đang có giao dịch trực tiếp, các giao
                      dịch đó sẽ được chuyển vào danh mục con vừa tạo.
                    </p>
                  )}
                </div>
              </FieldContainer>
            )}

            {/* Name */}
            <FieldContainer>
              <FieldLabel text="Tên danh mục" />

              <input
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSelectedTemplateId(null);
                }}
                maxLength={100}
                placeholder="Ví dụ: Ăn uống, mua sắm..."
                className="mt-1 w-full bg-transparent p-2
                text-sm font-bold
                text-[#263B2B]
                outline-none
                placeholder:text-[#8B7A4B]/60
                dark:text-[#F4E7C5]"
              />
            </FieldContainer>

            {/* Color */}
            <FieldContainer>
              <div className="flex items-center justify-between">
                <FieldLabel icon={<Palette size={13} />} text="Màu danh mục" />

                <button
                  type="button"
                  onClick={() => setShowPicker((current) => !current)}
                  className="text-[10px] font-black uppercase tracking-widest text-[#C86B3C]"
                >
                  Tùy chỉnh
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
                        ? "scale-110 border-[#263B2B] dark:border-[#F4E7C5]"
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
                  className="mt-4 rounded-[2rem]
                  border border-[#D6B56D]/40
                  bg-[#F4E7C5]/70 p-4
                  dark:bg-[#F4E7C5]/10"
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
              <FieldLabel icon={<Tag size={13} />} text="Icon danh mục" />

              <div className="relative mt-3">
                <Search
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#C86B3C]"
                />

                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Tìm icon..."
                  className="w-full rounded-2xl
                  border border-[#D6B56D]/45
                  bg-[#FFF9E8]
                  py-3 pl-11 pr-4
                  text-sm font-bold
                  text-[#263B2B]
                  outline-none
                  dark:bg-[#263B2B]/80
                  dark:text-[#F4E7C5]"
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
                          ? "border-[#263B2B] bg-[#263B2B]"
                          : "border-[#D6B56D]/35 bg-[#F4E7C5]/55"
                      }`}
                      title={icon}
                    >
                      <DynamicIcon
                        name={icon}
                        size={19}
                        color={selected ? "#FFF4D8" : selectedColor}
                      />
                    </button>
                  );
                })}
              </div>
            </FieldContainer>

            {/* Description */}
            <FieldContainer>
              <FieldLabel icon={<FileText size={13} />} text="Mô tả" />

              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Mô tả ngắn về danh mục..."
                className="mt-3 w-full resize-none rounded-2xl
                border border-[#D6B56D]/35
                bg-[#F4E7C5]/70 p-4
                text-sm font-semibold
                text-[#263B2B]
                outline-none
                dark:bg-[#F4E7C5]/10
                dark:text-[#F4E7C5]"
              />

              <p className="mt-1 text-right text-[10px] font-semibold text-[#7A6F45]/60">
                {description.length}/500
              </p>
            </FieldContainer>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2
              rounded-[2rem]
              bg-[#C86B3C] py-4
              text-xs font-black uppercase tracking-widest
              text-[#FFF4D8]
              transition-all
              hover:bg-[#9F4D2E]
              active:scale-95
              disabled:cursor-not-allowed
              disabled:opacity-60"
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

function FieldContainer({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="rounded-[2rem]
      border border-[#D6B56D]/45
      bg-[#FFF9E8] p-4
      dark:border-[#F4E7C5]/10
      dark:bg-[#263B2B]/80"
    >
      {children}
    </div>
  );
}

function FieldLabel({ text, icon }: { text: string; icon?: React.ReactNode }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[#6F8F72] dark:text-[#D6B56D]">
      {icon}
      {text}
    </label>
  );
}

function flattenTemplates(templates: CategoryTemplate[]): CategoryTemplate[] {
  return templates.flatMap((template) => [
    template,
    ...flattenTemplates(template.children ?? []),
  ]);
}
