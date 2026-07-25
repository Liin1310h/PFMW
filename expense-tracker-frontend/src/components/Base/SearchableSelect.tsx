import { useEffect, useMemo, useState, type ReactNode } from "react";

import { ChevronDown, ChevronRight, Plus } from "lucide-react";

import { useTranslation } from "../../hook/useTranslation";

interface SearchableSelectProps<T> {
  items: T[];

  value: T | null;
  onChange: (item: T) => void;

  getLabel: (item: T) => string;
  getKey: (item: T) => string | number;

  placeholder?: string;

  renderItem?: (item: T, isSelected: boolean) => ReactNode;

  renderIcon?: (item: T | null) => ReactNode;

  searchValue: string;
  setSearchValue: (value: string) => void;

  isFocused: boolean;
  setIsFocused: (value: boolean) => void;

  isOpen: boolean;
  setIsOpen: (value: boolean) => void;

  onAdd?: () => void;

  /*
   * Không truyền getParentKey:
   * danh sách hiển thị phẳng như tài khoản.
   *
   * Có truyền getParentKey:
   * danh sách hiển thị theo dạng cha - con.
   */
  getParentKey?: (item: T) => string | number | null | undefined;

  /*
   * Mặc định danh mục cha có con chỉ dùng để mở/đóng nhóm.
   * Bật true nếu vẫn muốn cho phép chọn trực tiếp danh mục cha.
   */
  allowSelectParent?: boolean;
}

export default function SearchableSelect<T>({
  items,
  value,
  onChange,
  getLabel,
  getKey,
  placeholder = "Select ...",

  renderItem,
  renderIcon,

  searchValue,
  setSearchValue,

  isFocused,
  setIsFocused,

  isOpen,
  setIsOpen,

  onAdd,

  getParentKey,
  allowSelectParent = false,
}: SearchableSelectProps<T>) {
  const { t } = useTranslation();

  const [expandedKeys, setExpandedKeys] = useState<Set<string | number>>(
    () => new Set(),
  );

  const normalizedSearch = searchValue.trim().toLocaleLowerCase("vi");

  const flatFilteredItems = useMemo(() => {
    if (!normalizedSearch) {
      return items;
    }

    return items.filter((item) =>
      getLabel(item).toLocaleLowerCase("vi").includes(normalizedSearch),
    );
  }, [items, normalizedSearch, getLabel]);

  const hierarchy = useMemo(() => {
    if (!getParentKey) {
      return null;
    }

    const itemByKey = new Map<string | number, T>();

    const childrenByParent = new Map<string | number, T[]>();

    items.forEach((item) => {
      itemByKey.set(getKey(item), item);
    });

    const roots: T[] = [];

    items.forEach((item) => {
      const parentKey = getParentKey(item);

      if (
        parentKey === null ||
        parentKey === undefined ||
        !itemByKey.has(parentKey)
      ) {
        roots.push(item);
        return;
      }

      const children = childrenByParent.get(parentKey) ?? [];

      children.push(item);

      childrenByParent.set(parentKey, children);
    });

    const sortByLabel = (first: T, second: T) =>
      getLabel(first).localeCompare(getLabel(second), "vi");

    roots.sort(sortByLabel);

    childrenByParent.forEach((children) => {
      children.sort(sortByLabel);
    });

    return {
      roots,
      childrenByParent,
    };
  }, [items, getKey, getLabel, getParentKey]);

  const visibleHierarchy = useMemo(() => {
    if (!hierarchy) {
      return null;
    }

    if (!normalizedSearch) {
      return hierarchy.roots.map((parent) => ({
        parent,
        children: hierarchy.childrenByParent.get(getKey(parent)) ?? [],
        forceExpanded: false,
      }));
    }

    return hierarchy.roots.flatMap((parent) => {
      const parentMatches = getLabel(parent)
        .toLocaleLowerCase("vi")
        .includes(normalizedSearch);

      const children = hierarchy.childrenByParent.get(getKey(parent)) ?? [];

      const matchingChildren = children.filter((child) =>
        getLabel(child).toLocaleLowerCase("vi").includes(normalizedSearch),
      );

      if (!parentMatches && matchingChildren.length === 0) {
        return [];
      }

      return [
        {
          parent,
          children: parentMatches ? children : matchingChildren,
          forceExpanded: true,
        },
      ];
    });
  }, [hierarchy, normalizedSearch, getKey, getLabel]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (!getParentKey || !value) {
      return;
    }

    const parentKey = getParentKey(value);

    if (parentKey === null || parentKey === undefined) {
      return;
    }

    setExpandedKeys((current) => {
      if (current.has(parentKey)) {
        return current;
      }

      const next = new Set(current);
      next.add(parentKey);

      return next;
    });
  }, [isOpen, value, getParentKey]);

  const selectItem = (item: T) => {
    onChange(item);

    setIsOpen(false);
    setIsFocused(false);
    setSearchValue(getLabel(item));
  };

  const toggleExpanded = (key: string | number) => {
    setExpandedKeys((current) => {
      const next = new Set(current);

      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }

      return next;
    });
  };

  const renderOptionContent = (item: T, isSelected: boolean) => {
    if (renderItem) {
      return renderItem(item, isSelected);
    }

    return <span className="text-sm font-black">{getLabel(item)}</span>;
  };

  const optionClass = (
    isSelected: boolean,
  ) => `w-full max-w-full overflow-hidden
    rounded-xl px-3 py-3 text-left
    transition-all duration-200
    ${
      isSelected
        ? "bg-[#263B2B] text-[#F4E7C5] dark:bg-[#F4E7C5] dark:text-[#263B2B]"
        : "text-[#263B2B] hover:bg-[#F4E7C5]/80 hover:text-[#C86B3C] dark:text-[#F4E7C5] dark:hover:bg-[#F4E7C5]/10"
    }`;

  const hasVisibleItems =
    getParentKey && visibleHierarchy
      ? visibleHierarchy.length > 0
      : flatFilteredItems.length > 0;

  return (
    <div className="relative w-full min-w-0">
      {/* Input */}
      <div
        className={`flex min-w-0 items-center gap-2
        rounded-2xl border p-2
        bg-[#FFF9E8]
        shadow-[0_10px_24px_rgba(38,59,43,0.06)]
        transition-all duration-300
        dark:bg-[#263B2B]/80
        ${
          isOpen || isFocused
            ? "border-[#C86B3C]/60 ring-2 ring-[#C86B3C]/20"
            : "border-[#D6B56D]/45 dark:border-[#F4E7C5]/10"
        }`}
      >
        <div
          className="flex h-10 w-10 shrink-0
          items-center justify-center
          rounded-xl border
          border-[#D6B56D]/35
          bg-[#F4E7C5]/80
          text-[#C86B3C]
          dark:border-[#F4E7C5]/10
          dark:bg-[#F4E7C5]/10"
        >
          {renderIcon ? renderIcon(value) : null}
        </div>

        <input
          type="text"
          value={isFocused ? searchValue : value ? getLabel(value) : ""}
          onChange={(event) => {
            setSearchValue(event.target.value);

            setIsOpen(true);
          }}
          onFocus={() => {
            setIsFocused(true);
            setIsOpen(true);
          }}
          onBlur={() => {
            setTimeout(() => {
              setIsFocused(false);
              setIsOpen(false);

              setSearchValue(value ? getLabel(value) : "");
            }, 200);
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1
          bg-transparent p-2
          text-sm font-black
          text-[#263B2B]
          outline-none
          placeholder:text-[#8B7A4B]/60
          dark:text-[#F4E7C5]
          dark:placeholder:text-[#F4E7C5]/35"
        />

        {onAdd && (
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              onAdd();
            }}
            className="flex h-9 w-9
            shrink-0 items-center
            justify-center rounded-xl
            bg-[#C86B3C]/12
            text-[#C86B3C]
            transition-all
            hover:bg-[#C86B3C]
            hover:text-[#FFF4D8]
            active:scale-95
            dark:bg-[#F4E7C5]/10
            dark:text-[#D6B56D]
            dark:hover:bg-[#C86B3C]
            dark:hover:text-[#FFF4D8]"
          >
            <Plus size={18} strokeWidth={3} />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div
          className="absolute left-0 right-0
          z-[200] mt-2 w-full
          max-h-64 overflow-hidden
          rounded-2xl border
          border-[#D6B56D]/50
          bg-[#FFF9E8]
          shadow-[0_22px_55px_rgba(38,59,43,0.22)]
          animate-in fade-in
          slide-in-from-top-2
          duration-200
          dark:border-[#F4E7C5]/10
          dark:bg-[#263B2B]"
        >
          <div className="max-h-64 overflow-y-auto p-2 custom-scrollbar">
            {hasVisibleItems ? (
              getParentKey && visibleHierarchy ? (
                visibleHierarchy.map(({ parent, children, forceExpanded }) => {
                  const parentKey = getKey(parent);

                  const parentSelected =
                    Boolean(value) && getKey(value as T) === parentKey;

                  const hasChildren = children.length > 0;

                  const expanded = forceExpanded || expandedKeys.has(parentKey);

                  return (
                    <div key={parentKey} className="space-y-1">
                      <div
                        role="button"
                        tabIndex={0}
                        onMouseDown={(event) => {
                          event.preventDefault();

                          if (hasChildren && !allowSelectParent) {
                            toggleExpanded(parentKey);

                            return;
                          }

                          selectItem(parent);
                        }}
                        onKeyDown={(event) => {
                          if (event.key !== "Enter" && event.key !== " ") {
                            return;
                          }

                          event.preventDefault();

                          if (hasChildren && !allowSelectParent) {
                            toggleExpanded(parentKey);

                            return;
                          }

                          selectItem(parent);
                        }}
                        className={optionClass(parentSelected)}
                      >
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            {renderOptionContent(parent, parentSelected)}
                          </div>

                          {hasChildren && (
                            <button
                              type="button"
                              tabIndex={-1}
                              onMouseDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();

                                toggleExpanded(parentKey);
                              }}
                              className="flex h-8 w-8
                                shrink-0 items-center
                                justify-center
                                rounded-lg
                                text-[#7A6F45]
                                hover:bg-[#D6B56D]/20
                                dark:text-[#D6B56D]"
                            >
                              {expanded ? (
                                <ChevronDown size={16} />
                              ) : (
                                <ChevronRight size={16} />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {hasChildren && expanded && (
                        <div className="ml-5 space-y-1 border-l border-[#D6B56D]/35 pl-2 dark:border-[#F4E7C5]/10">
                          {children.map((child) => {
                            const childKey = getKey(child);

                            const childSelected =
                              Boolean(value) && getKey(value as T) === childKey;

                            return (
                              <button
                                key={childKey}
                                type="button"
                                onMouseDown={(event) => {
                                  event.preventDefault();

                                  selectItem(child);
                                }}
                                className={optionClass(childSelected)}
                              >
                                {renderOptionContent(child, childSelected)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                flatFilteredItems.map((item) => {
                  const isSelected =
                    Boolean(value) && getKey(value as T) === getKey(item);

                  return (
                    <button
                      key={getKey(item)}
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault();

                        selectItem(item);
                      }}
                      className={optionClass(isSelected)}
                    >
                      {renderOptionContent(item, isSelected)}
                    </button>
                  );
                })
              )
            ) : (
              <div className="p-6 text-center">
                <p className="text-[10px] font-black uppercase tracking-widest text-[#6F8F72] dark:text-[#D6B56D]">
                  {t.common.notFound}
                </p>

                {onAdd && (
                  <button
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onAdd();
                    }}
                    className="mt-4 inline-flex
                    items-center
                    justify-center gap-2
                    rounded-2xl
                    bg-[#C86B3C]
                    px-4 py-2.5
                    text-[10px]
                    font-black uppercase
                    tracking-widest
                    text-[#FFF4D8]
                    transition-all
                    hover:bg-[#9F4D2E]
                    active:scale-95"
                  >
                    <Plus size={14} strokeWidth={3} />
                    Thêm mới
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
