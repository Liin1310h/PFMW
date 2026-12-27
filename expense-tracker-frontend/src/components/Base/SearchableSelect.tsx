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

    return <span className="text-sm font-semibold">{getLabel(item)}</span>;
  };

  const optionClass = (
    isSelected: boolean,
  ) => `w-full max-w-full overflow-hidden
    rounded-xl px-3 py-3 text-left
    transition-all duration-200
    ${
      isSelected
        ? "bg-primary text-on-primary  "
        : "text-ink hover:bg-subtle hover:text-primary  "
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
        rounded-lg border p-2
        bg-surface
        
        transition-all duration-300
        
        ${
          isOpen || isFocused
            ? "border-primary/40 ring-2 ring-primary/30"
            : "border-line "
        }`}
      >
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-subtle text-primary"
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
          className="min-w-0 flex-1 bg-transparent p-2 text-sm font-semibold text-ink outline-none placeholder:text-muted"
        />

        {onAdd && (
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              onAdd();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary transition-all hover:bg-subtle hover:text-ink"
          >
            <Plus size={18} strokeWidth={3} />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div
          className="absolute left-0 right-0 z-[200] mt-2 w-full max-h-64 overflow-hidden rounded-lg border border-line bg-surface duration-200"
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
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle"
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
                        <div className="ml-5 space-y-1 border-l border-line pl-2">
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
                <p className="text-sm font-medium text-muted">
                  {t.common.notFound}
                </p>

                {onAdd && (
                  <button
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onAdd();
                    }}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-all hover:bg-primary-strong"
                  >
                    <Plus size={14} strokeWidth={3} />
                    {t.common.addNew}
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
