import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FileText,
  FolderTree,
  Layers3,
  Palette,
  Search,
  X,
} from "lucide-react";
import { HexColorPicker } from "react-colorful";
import toast from "react-hot-toast";

import { DynamicIcon } from "../Base/DynamicIcon";

import type {
  AdminCategoryTemplate,
  AdminCategoryType,
  CreateCategoryTemplatePayload,
  UpdateCategoryTemplatePayload,
} from "../../types/admin";
import { getErrorMessage } from "../../utils/getErrorMessage";
import {
  SpendingPriority,
  type SpendingPriority as SpendingPriorityValue,
} from "../../types/enum";

interface Props {
  isOpen: boolean;
  onClose: () => void;

  initialData?: AdminCategoryTemplate | null;
  parentTemplate?: AdminCategoryTemplate | null;

  onSubmit: (
    payload: CreateCategoryTemplatePayload | UpdateCategoryTemplatePayload,
    id?: number,
  ) => Promise<void>;

  title?: string;
  submitText?: string;
}

const CATEGORY_TYPE_EXPENSE: AdminCategoryType = 1;
const CATEGORY_TYPE_INCOME: AdminCategoryType = 2;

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
  "Pizza",
  "Tag",
  "Laptop",
  "Banknote",
  "Receipt",
  "House",
  "CircleDollarSign",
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

export default function AdminCategoryModal({
  isOpen,
  onClose,
  initialData,
  parentTemplate,
  onSubmit,
  title,
  submitText,
}: Props) {
  const isEditing = Boolean(initialData);
  const isCreatingChild = !isEditing && Boolean(parentTemplate);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AdminCategoryType>(CATEGORY_TYPE_EXPENSE);

  const [selectedIcon, setSelectedIcon] = useState("Tag");
  const [selectedColor, setSelectedColor] = useState("#C86B3C");

  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);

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
      setCode(initialData.code);
      setName(initialData.name);
      setType(initialData.type);
      setSelectedIcon(initialData.icon || "Tag");
      setSelectedColor(initialData.color || "#C86B3C");
      setDescription(initialData.description || "");
      setSortOrder(initialData.sortOrder);

      setSpendingPriority(
        initialData.type === CATEGORY_TYPE_EXPENSE
          ? (initialData.spendingPriority ?? SpendingPriority.Essential)
          : SpendingPriority.Essential,
      );
    } else {
      const initialType = parentTemplate?.type ?? CATEGORY_TYPE_EXPENSE;

      setCode(parentTemplate ? `${parentTemplate.code}_` : "");

      setName("");

      setType(initialType);

      setSelectedIcon("Tag");

      setSelectedColor(parentTemplate?.color ?? "#C86B3C");

      setDescription("");
      setSortOrder(0);

      setSpendingPriority(
        initialType === CATEGORY_TYPE_EXPENSE
          ? (parentTemplate?.spendingPriority ?? SpendingPriority.Essential)
          : SpendingPriority.Essential,
      );
    }

    setSearchTerm("");
    setShowPicker(false);
  }, [initialData, parentTemplate, isOpen]);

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

  const modalTitle =
    title ??
    (isEditing
      ? "Chỉnh sửa danh mục mẫu"
      : isCreatingChild
        ? `Thêm danh mục con cho ${parentTemplate?.name}`
        : "Tạo danh mục mẫu");

  const modalSubmitText = isSubmitting
    ? "ĐANG LƯU..."
    : (submitText ?? (isEditing ? "CẬP NHẬT" : "TẠO DANH MỤC"));

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }

    onClose();
  };

  const handleNameChange = (value: string) => {
    setName(value);

    if (isEditing) {
      return;
    }

    const generatedCode = generateTemplateCode(value, parentTemplate?.code);

    setCode(generatedCode);
  };

  const handleSubmit = async () => {
    const normalizedName = name.trim();

    if (!normalizedName) {
      toast.error("Vui lòng nhập tên danh mục mẫu.");
      return;
    }

    if (normalizedName.length > 100) {
      toast.error("Tên danh mục không được vượt quá 100 ký tự.");
      return;
    }

    if (!isEditing && !code.trim()) {
      toast.error("Tên danh mục cần chứa ít nhất một chữ cái hoặc chữ số.");
      return;
    }

    if (description.trim().length > 500) {
      toast.error("Mô tả không được vượt quá 500 ký tự.");
      return;
    }

    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      toast.error("Thứ tự hiển thị phải là số nguyên không âm.");
      return;
    }

    setIsSubmitting(true);

    try {
      if (initialData) {
        const updatePayload: UpdateCategoryTemplatePayload = {
          name: normalizedName,
          icon: selectedIcon,
          color: selectedColor.toUpperCase(),
          description: description.trim() || null,
          sortOrder,
          spendingPriority:
            type === CATEGORY_TYPE_EXPENSE
              ? spendingPriority
              : SpendingPriority.Essential,
        };

        await onSubmit(updatePayload, initialData.id);
      } else {
        const createPayload: CreateCategoryTemplatePayload = {
          code,
          name: normalizedName,

          type: parentTemplate?.type ?? type,

          parentTemplateId: parentTemplate?.id ?? null,

          icon: selectedIcon,
          color: selectedColor.toUpperCase(),

          description: description.trim() || null,

          sortOrder,

          spendingPriority:
            (parentTemplate?.type ?? type) === CATEGORY_TYPE_EXPENSE
              ? spendingPriority
              : SpendingPriority.Essential,
        };

        await onSubmit(createPayload);
      }
    } catch (error) {
      console.error(error);

      toast.error(getErrorMessage(error, "Có lỗi xảy ra. Vui lòng thử lại."));
    } finally {
      setIsSubmitting(false);
    }
  };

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

        <div className="relative z-10 flex justify-center py-3 md:hidden">
          <div className="h-1.5 w-12 rounded-full bg-[#D6B56D]/60 dark:bg-[#F4E7C5]/20" />
        </div>

        <div className="relative z-10 flex items-center justify-between border-b border-[#D6B56D]/35 px-5 py-4 dark:border-[#F4E7C5]/10">
          <div>
            <h2 className="text-lg font-black uppercase text-[#263B2B] dark:text-[#F4E7C5]">
              {modalTitle}
            </h2>

            {parentTemplate && !isEditing && (
              <p className="mt-1 text-xs font-semibold text-[#7A6F45] dark:text-[#F4E7C5]/55">
                Danh mục cha: <strong>{parentTemplate.name}</strong>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="flex h-10 w-10 items-center justify-center rounded-2xl
              bg-[#F4E7C5]/70 text-[#263B2B]
              hover:bg-[#C86B3C] hover:text-[#FFF4D8]
              dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]
              transition-all active:scale-95 disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative z-10 max-h-[calc(92vh-150px)] overflow-y-auto p-5 space-y-5 custom-scrollbar">
          {/* Preview */}
          <div
            className="rounded-[2rem]
              bg-[#F4E7C5]/65 dark:bg-[#F4E7C5]/10
              border border-[#D6B56D]/35 dark:border-[#F4E7C5]/10
              p-4 flex items-center gap-4"
          >
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#D6B56D]/35"
              style={{
                backgroundColor: `${selectedColor}20`,
              }}
            >
              <DynamicIcon
                name={selectedIcon}
                size={24}
                color={selectedColor}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-lg font-black text-[#263B2B] dark:text-[#F4E7C5]">
                  {name || "Tên danh mục mẫu"}
                </p>

                <span
                  className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase ${
                    type === CATEGORY_TYPE_EXPENSE
                      ? "bg-[#C86B3C]/12 text-[#C86B3C]"
                      : "bg-[#6F8F72]/15 text-[#6F8F72]"
                  }`}
                >
                  {type === CATEGORY_TYPE_EXPENSE ? "Chi tiêu" : "Thu nhập"}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`grid gap-2 grid-cols-1 ${
              parentTemplate || initialData?.parentTemplateId
                ? "lg:grid-cols-2"
                : "lg:grid-cols-1"
            }`}
          >
            {/* Type */}
            <FieldContainer>
              <FieldLabel icon={<Layers3 size={13} />} text="Loại danh mục" />

              <select
                value={type}
                onChange={(event) => {
                  const nextType = Number(
                    event.target.value,
                  ) as AdminCategoryType;

                  setType(nextType);

                  if (nextType === CATEGORY_TYPE_INCOME) {
                    setSpendingPriority(SpendingPriority.Essential);
                  }
                }}
                disabled={isEditing || isCreatingChild}
                className="mt-2 w-full rounded-2xl border border-[#D6B56D]/30
      bg-[#F4E7C5]/60 px-4 py-3 text-sm font-bold
      text-[#263B2B] outline-none
      disabled:cursor-not-allowed disabled:opacity-55
      dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]"
              >
                <option value={CATEGORY_TYPE_EXPENSE}>Chi tiêu</option>
                <option value={CATEGORY_TYPE_INCOME}>Thu nhập</option>
              </select>
            </FieldContainer>

            {/* Parent */}
            {(parentTemplate || initialData?.parentTemplateId) && (
              <FieldContainer>
                <FieldLabel
                  icon={<FolderTree size={13} />}
                  text="Danh mục cha"
                />

                <div className="mt-2 rounded-2xl border border-[#D6B56D]/30 bg-[#F4E7C5]/55 px-4 py-3 dark:bg-[#F4E7C5]/10">
                  <p className="font-bold text-[#263B2B] dark:text-[#F4E7C5]">
                    {parentTemplate?.name ??
                      `Template #${initialData?.parentTemplateId}`}
                  </p>

                  <p className="mt-0.5 text-[10px] font-semibold text-[#7A6F45]/65 dark:text-[#F4E7C5]/45">
                    Không thể chuyển danh mục sang nhóm khác sau khi tạo.
                  </p>
                </div>
              </FieldContainer>
            )}
          </div>

          {type === CATEGORY_TYPE_EXPENSE && (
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

          {/* Name */}
          <FieldContainer>
            <FieldLabel text="Tên danh mục" />

            <input
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              maxLength={100}
              placeholder="Ví dụ: Cà phê"
              className="mt-1 w-full bg-transparent p-2 font-bold
                text-[#263B2B] outline-none
                placeholder:text-[#8B7A4B]/60
                dark:text-[#F4E7C5]"
            />
          </FieldContainer>

          {/* Icon + color */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_.8fr] gap-5">
            <FieldContainer>
              <FieldLabel text="Icon" />

              <div className="relative mt-2">
                <Search
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6F8F72]"
                />

                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Tìm icon..."
                  className="w-full rounded-2xl border border-[#D6B56D]/35
                    bg-[#F4E7C5]/70 py-3 pl-10 pr-4
                    text-sm font-bold text-[#263B2B] outline-none
                    placeholder:text-[#8B7A4B]/60
                    dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]"
                />
              </div>

              <div className="mt-3 grid grid-cols-7 sm:grid-cols-10 gap-2 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                {filteredIcons.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setSelectedIcon(icon)}
                    className={`flex h-10 items-center justify-center rounded-xl transition-all active:scale-95 ${
                      selectedIcon === icon
                        ? "bg-[#C86B3C]"
                        : "bg-[#F4E7C5]/70 hover:bg-[#E7C87D]/60 dark:bg-[#F4E7C5]/10"
                    }`}
                    title={icon}
                  >
                    <DynamicIcon
                      name={icon}
                      size={18}
                      color={selectedIcon === icon ? "#FFF4D8" : selectedColor}
                    />
                  </button>
                ))}
              </div>
            </FieldContainer>

            <FieldContainer>
              <FieldLabel text="Màu sắc" />

              <div className="mt-3 grid grid-cols-4 gap-2">
                {AVAILABLE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`h-10 rounded-xl border-2 transition-all active:scale-95 ${
                      selectedColor === color
                        ? "scale-105 border-[#263B2B] dark:border-[#F4E7C5]"
                        : "border-transparent"
                    }`}
                    style={{
                      backgroundColor: color,
                    }}
                    title={color}
                  />
                ))}
              </div>

              <div className="relative mt-4" ref={pickerRef}>
                <button
                  type="button"
                  onClick={() => setShowPicker((current) => !current)}
                  className="flex w-full items-center justify-center gap-2
                    rounded-2xl border border-[#D6B56D]/35
                    bg-[#F4E7C5]/70 py-3
                    text-xs font-black uppercase tracking-widest
                    text-[#7A6F45] transition-all active:scale-95
                    dark:bg-[#F4E7C5]/10 dark:text-[#D6B56D]"
                >
                  <Palette size={15} />
                  Tùy chỉnh
                </button>

                {showPicker && (
                  <div className="absolute right-0 z-[120] mt-3 overflow-hidden rounded-2xl border border-[#D6B56D]/40 shadow-2xl">
                    <HexColorPicker
                      color={selectedColor}
                      onChange={setSelectedColor}
                    />
                  </div>
                )}
              </div>
            </FieldContainer>
          </div>

          {/* Description */}
          <FieldContainer>
            <FieldLabel icon={<FileText size={13} />} text="Mô tả" />

            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Mô tả ngắn về danh mục mẫu..."
              className="mt-2 w-full resize-none rounded-2xl
                border border-[#D6B56D]/35
                bg-[#F4E7C5]/70 p-4
                text-sm font-semibold text-[#263B2B] outline-none
                placeholder:text-[#8B7A4B]/60
                focus:ring-2 focus:ring-[#C86B3C]/25
                dark:bg-[#F4E7C5]/10 dark:text-[#F4E7C5]"
            />

            <p className="mt-1 text-right text-[10px] font-semibold text-[#7A6F45]/60 dark:text-[#F4E7C5]/40">
              {description.length}/500
            </p>
          </FieldContainer>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isSubmitting}
            className="w-full rounded-[2rem] bg-[#C86B3C] py-5
              text-xs font-black uppercase tracking-widest text-[#FFF4D8]
              shadow-[0_18px_45px_rgba(200,107,60,0.22)]
              transition-all hover:bg-[#9F4D2E] active:scale-95
              disabled:cursor-not-allowed disabled:opacity-60"
          >
            {modalSubmitText}
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldContainer({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-[2rem] border border-[#D6B56D]/45
      bg-[#FFF9E8] p-4
      dark:border-[#F4E7C5]/10 dark:bg-[#263B2B]/80"
    >
      {children}
    </div>
  );
}

function FieldLabel({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[#6F8F72] dark:text-[#D6B56D]">
      {icon}
      {text}
    </label>
  );
}

function generateTemplateCode(name: string, parentCode?: string): string {
  const normalizedName = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^A-Z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!normalizedName) {
    return parentCode ? `${parentCode}_` : "";
  }

  return parentCode
    ? `${parentCode}_${normalizedName}`.slice(0, 50)
    : normalizedName.slice(0, 50);
}
