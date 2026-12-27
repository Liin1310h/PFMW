import { useState } from "react";
import { Tag } from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";
import type { Category } from "../../types/category";
import { DynamicIcon } from "../Base/DynamicIcon";
import SearchableSelect from "../Base/SearchableSelect";

interface Props {
  categories: Category[];
  value?: Category;
  onChange: (category: Category) => void;
  searchValue: string;
  setSearchValue: (value: string) => void;
  onAdd: () => void;
}

export default function CategorySelectField({
  categories,
  value,
  onChange,
  searchValue,
  setSearchValue,
  onAdd,
}: Props) {
  const { t } = useTranslation();

  const [isFocused, setIsFocused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium flex items-center gap-2 ml-2 text-muted">
        <Tag size={12} />
        {t.common.categories}
      </label>

      <SearchableSelect
        items={categories}
        value={value || null}
        placeholder={t.common.select}
        onChange={onChange}
        getLabel={(category) => category.name}
        getKey={(category) => category.id}
        getParentKey={(category) => category.parentCategoryId}
        searchValue={searchValue}
        setSearchValue={setSearchValue}
        isFocused={isFocused}
        setIsFocused={setIsFocused}
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        onAdd={onAdd}
        renderIcon={(category) =>
          category ? (
            <DynamicIcon
              name={category.icon}
              size={20}
              color="rgb(var(--primary))"
            />
          ) : (
            <Tag size={20} className="text-muted" />
          )
        }
        renderItem={(category, selected) => (
          <div className="flex items-center gap-3">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{
                backgroundColor: "rgb(var(--primary-soft))",
              }}
            >
              <DynamicIcon
                name={category.icon}
                size={16}
                color="rgb(var(--primary))"
              />
            </div>

            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold">
                {category.name}
              </span>

              {category.isArchived && (
                <span className="text-sm font-medium text-muted">
                  {t.category.archived}
                </span>
              )}
            </div>

            {selected && (
              <div className="ml-auto h-2 w-2 rounded-full bg-primary" />
            )}
          </div>
        )}
      />
    </div>
  );
}
