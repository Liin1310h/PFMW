import { useTranslation } from "../../hook/useTranslation";
import { fillText, getT } from "../../utils/i18n";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import ModalPortal from "../Base/ModalPortal";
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
    get label() {
      return getT().dashboard.prioMandatory;
    },
    get description() {
      return getT().common.highPrioritySpendingThatIsHard;
    },
  },
  {
    value: SpendingPriority.Essential,
    get label() {
      return getT().dashboard.prioEssential;
    },
    get description() {
      return getT().common.neededForEverydayLife;
    },
  },
  {
    value: SpendingPriority.Flexible,
    get label() {
      return getT().dashboard.prioFlexible;
    },
    get description() {
      return getT().common.canBeAdjustedToBalanceThe;
    },
  },
  {
    value: SpendingPriority.Discretionary,
    get label() {
      return getT().common.optional;
    },
    get description() {
      return getT().common.canBeCutWithLittleEffect;
    },
  },
];

const AVAILABLE_COLORS = [
  "#56488F",
  "#7A6DB0",
  "#A097C6",
  "#3F6C7A",
  "#6A93A0",
  "#4C7A63",
  "#86A894",
  "#8A5A78",
  "#B08AA2",
  "#9A5B52",
  "#C08C80",
  "#8A744A",
  "#B5A17A",
  "#4E5D8A",
  "#8590B5",
  "#6B6780",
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
  const { t } = useTranslation();
  const isEditing = Boolean(initialData);
  const isCreatingChild = !isEditing && Boolean(parentTemplate);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AdminCategoryType>(CATEGORY_TYPE_EXPENSE);

  const [selectedIcon, setSelectedIcon] = useState("Tag");
  const [selectedColor, setSelectedColor] = useState("#56488F");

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
      setSelectedColor(initialData.color || "#56488F");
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

      setSelectedColor(parentTemplate?.color ?? "#56488F");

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
      ? t.admin.editTemplateCategory
      : isCreatingChild
        ? fillText(t.common.addASubcategoryTo, parentTemplate?.name)
        : t.admin.createTemplateCategory);

  const modalSubmitText = isSubmitting
    ? t.common.saving
    : (submitText ?? (isEditing ? t.common.update : t.common.createCategory));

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
      toast.error(t.admin.enterATemplateCategoryName);
      return;
    }

    if (normalizedName.length > 100) {
      toast.error(t.common.theCategoryNameCannotBeLonger);
      return;
    }

    if (!isEditing && !code.trim()) {
      toast.error(t.admin.theCategoryNameNeedsAtLeast);
      return;
    }

    if (description.trim().length > 500) {
      toast.error(t.common.theDescriptionCannotBeLongerThan);
      return;
    }

    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      toast.error(t.admin.theDisplayOrderMustBeA);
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

      toast.error(getErrorMessage(error, t.admin.somethingWentWrongPleaseTryAgain));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <ModalPortal onClose={handleClose}>
    <div className="absolute inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-scrim pointer-events-auto"
        onClick={onClose}
      />
      <div
        className="relative z-10 mx-auto h-full w-full max-w-2xl pointer-events-auto overflow-hidden rounded-xl bg-surface border border-line shadow-overlay duration-300"
      >


        <div className="relative z-10 flex justify-center py-3 md:hidden">
          <div className="h-1.5 w-12 rounded-full bg-subtle" />
        </div>

        <div className="relative z-10 flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {modalTitle}
            </h2>

            {parentTemplate && !isEditing && (
              <p className="mt-1 text-sm font-medium text-muted">
                {t.common.parentCategory} <strong>{parentTemplate.name}</strong>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-subtle text-ink hover:bg-subtle hover:text-ink transition-all disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative z-10 max-h-[calc(92vh-150px)] overflow-y-auto p-5 space-y-5 custom-scrollbar">
          {/* Preview */}
          <div
            className="rounded-xl bg-subtle border border-line p-4 flex items-center gap-4"
          >
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-line"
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
                <p className="truncate text-lg font-semibold text-ink">
                  {name || t.admin.templateCategoryName}
                </p>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold  ${
                    type === CATEGORY_TYPE_EXPENSE
                      ? "bg-primary-soft text-primary"
                      : "bg-primary-soft text-muted"
                  }`}
                >
                  {type === CATEGORY_TYPE_EXPENSE ? t.common.expense : t.common.income}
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
              <FieldLabel icon={<Layers3 size={13} />} text={t.common.categoryType} />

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
                className="mt-2 w-full rounded-lg border border-line bg-subtle px-4 py-3 text-sm font-medium text-ink outline-none disabled:cursor-not-allowed disabled:opacity-55"
              >
                <option value={CATEGORY_TYPE_EXPENSE}>{t.common.expense}</option>
                <option value={CATEGORY_TYPE_INCOME}>{t.common.income}</option>
              </select>
            </FieldContainer>

            {/* Parent */}
            {(parentTemplate || initialData?.parentTemplateId) && (
              <FieldContainer>
                <FieldLabel
                  icon={<FolderTree size={13} />}
                  text={t.common.parentCategory2}
                />

                <div className="mt-2 rounded-lg border border-line bg-subtle px-4 py-3">
                  <p className="font-medium text-ink">
                    {parentTemplate?.name ??
                      `Template #${initialData?.parentTemplateId}`}
                  </p>

                  <p className="mt-0.5 text-sm font-medium text-muted">
                    {t.common.youCannotMoveACategoryTo}
                  </p>
                </div>
              </FieldContainer>
            )}
          </div>

          {type === CATEGORY_TYPE_EXPENSE && (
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

          {/* Name */}
          <FieldContainer>
            <FieldLabel text={t.common.categoryName} />

            <input
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              maxLength={100}
              placeholder={t.admin.exampleCoffee}
              className="mt-1 w-full bg-transparent p-2 font-medium text-ink outline-none placeholder:text-muted"
            />
          </FieldContainer>

          {/* Icon + color */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_.8fr] gap-5">
            <FieldContainer>
              <FieldLabel text="Icon" />

              <div className="relative mt-2">
                <Search
                  size={16}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
                />

                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t.common.searchIcons}
                  className="w-full rounded-lg border border-line bg-subtle py-3 pl-10 pr-4 text-sm font-medium text-ink outline-none placeholder:text-muted"
                />
              </div>

              <div className="mt-3 grid grid-cols-7 sm:grid-cols-10 gap-2 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                {filteredIcons.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setSelectedIcon(icon)}
                    className={`flex h-10 items-center justify-center rounded-xl transition-all  ${
                      selectedIcon === icon
                        ? "bg-primary"
                        : "bg-subtle hover:bg-subtle "
                    }`}
                    title={icon}
                  >
                    <DynamicIcon
                      name={icon}
                      size={18}
                      color={selectedIcon === icon ? "rgb(var(--on-primary))" : "rgb(var(--ink))"}
                    />
                  </button>
                ))}
              </div>
            </FieldContainer>

            <FieldContainer>
              <FieldLabel text={t.admin.color} />

              <div className="mt-3 grid grid-cols-4 gap-2">
                {AVAILABLE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`h-10 rounded-xl border-2 transition-all  ${
                      selectedColor === color
                        ? "scale-105 border-primary "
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
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-subtle py-3 text-sm font-medium text-muted transition-all"
                >
                  <Palette size={15} />
                  {t.common.custom}
                </button>

                {showPicker && (
                  <div className="absolute right-0 z-[120] mt-3 overflow-hidden rounded-lg border border-line shadow-overlay">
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
            <FieldLabel icon={<FileText size={13} />} text={t.common.description} />

            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder={t.admin.shortDescriptionOfTheTemplateCategory}
              className="mt-2 w-full resize-none rounded-lg border border-line bg-subtle p-4 text-sm font-normal text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-primary/30"
            />

            <p className="mt-1 text-right text-sm font-medium text-muted">
              {description.length}/500
            </p>
          </FieldContainer>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={isSubmitting}
            className="w-full rounded-xl bg-primary py-5 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong disabled:cursor-not-allowed disabled:opacity-60"
          >
            {modalSubmitText}
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}

function FieldContainer({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-xl border border-line bg-surface p-4"
    >
      {children}
    </div>
  );
}

function FieldLabel({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <label className="ml-2 flex items-center gap-2 text-sm font-medium text-muted">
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
