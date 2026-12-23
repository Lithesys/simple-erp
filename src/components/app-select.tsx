"use client";

import { useEffect, useId, useState } from "react";
import Select, { type GroupBase, type StylesConfig } from "react-select";
import {
  components,
  type DropdownIndicatorProps,
  type InputActionMeta,
} from "react-select";
import { ChevronDown, Search } from "lucide-react";
import { matchesSearchQuery } from "@/lib/search";
import {
  PickerOptionContent,
  type PickerOptionPresentation,
} from "@/components/picker-option-content";

export type AppSelectOption = {
  value: string;
  label: string;
  appearance?: "primary";
  sku?: string;
  productName?: string;
  presentation?: PickerOptionPresentation;
};

type AppSelectProps = {
  id?: string;
  ariaLabel: string;
  options: AppSelectOption[];
  value: string | number;
  onChange: (value: string) => void;
  isMulti?: false;
  placeholder?: string;
  isDisabled?: boolean;
  isClearable?: boolean;
  isSearchable?: boolean;
  showSearchIcon?: boolean;
  menuRequiresSearch?: boolean;
  onSearchInputChange?: (value: string) => void;
  isLoading?: boolean;
  noOptionsMessage?: string;
  hideMultiValueTags?: boolean;
  size?: "sm";
};

const styles: StylesConfig<
  AppSelectOption,
  boolean,
  GroupBase<AppSelectOption>
> = {
  control: (base, state) => ({
    ...base,
    minHeight:
      "var(--app-select-control-height, var(--control-height-compact))",
    fontSize: "var(--font-size-control)",
    borderColor: state.isFocused ? "var(--primary)" : "var(--border)",
    borderRadius: "var(--radius-input)",
    backgroundColor: state.isDisabled
      ? "var(--surface-subtle)"
      : "var(--surface)",
    boxShadow: state.isFocused ? "var(--shadow-focus)" : "none",
    "&:hover": { borderColor: "var(--primary)" },
    "&:active": {
      borderColor: "var(--primary)",
      boxShadow: "var(--shadow-focus)",
    },
  }),
  valueContainer: (base) => ({
    ...base,
    minHeight:
      "calc(var(--app-select-control-height, var(--control-height-compact)) - 2px)",
    height: "auto",
    padding: "2px 9px",
    fontSize: "var(--font-size-control)",
  }),
  input: (base) => ({ ...base, margin: 0, padding: 0, fontSize: "inherit" }),
  singleValue: (base) => ({
    ...base,
    color: "var(--text-primary)",
    fontSize: "inherit",
  }),
  placeholder: (base) => ({
    ...base,
    color: "var(--text-secondary)",
    fontSize: "inherit",
  }),
  indicatorsContainer: (base) => ({
    ...base,
    minHeight:
      "calc(var(--app-select-control-height, var(--control-height-compact)) - 2px)",
  }),
  multiValue: (base) => ({
    ...base,
    maxWidth: "100%",
    backgroundColor: "var(--primary-subtle)",
  }),
  multiValueLabel: (base) => ({
    ...base,
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    color: "var(--text-primary)",
    fontSize: "inherit",
  }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (base) => ({
    ...base,
    padding: 5,
    color: "var(--text-secondary)",
    "&:hover": { color: "var(--text-primary)" },
  }),
  clearIndicator: (base) => ({
    ...base,
    padding: 5,
    color: "var(--text-secondary)",
    "&:hover": { color: "var(--text-primary)" },
  }),
  menu: (base) => ({
    ...base,
    zIndex: "var(--z-modal-popover)",
    marginTop: 4,
    overflow: "hidden",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-button)",
    backgroundColor: "var(--surface)",
    boxShadow: "var(--shadow-card)",
  }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 260 }),
  menuPortal: (base) => ({ ...base, zIndex: "var(--z-modal-popover)" }),
  option: (base, state) => {
    const primaryAction = state.data.appearance === "primary";
    return {
      ...base,
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      minHeight: "var(--control-height-touch, 44px)",
      padding: "8px 10px",
      borderRadius: "var(--radius-input)",
      fontSize: "var(--font-size-control)",
      whiteSpace: "normal",
      overflowWrap: "anywhere",
      fontWeight: primaryAction ? "var(--weight-semibold)" : base.fontWeight,
      color: primaryAction ? "var(--surface)" : "var(--text-primary)",
      backgroundColor: primaryAction
        ? state.isFocused
          ? "var(--primary-hover)"
          : "var(--primary)"
        : state.isSelected || state.isFocused
          ? "var(--primary-subtle)"
          : "transparent",
      cursor: "pointer",
    };
  },
};

type AppMultiSelectProps = Omit<
  AppSelectProps,
  "value" | "onChange" | "isMulti"
> & {
  isMulti: true;
  value: string[];
  onChange: (value: string[]) => void;
};

function SearchDropdownIndicator(
  props: DropdownIndicatorProps<
    AppSelectOption,
    boolean,
    GroupBase<AppSelectOption>
  >,
) {
  return (
    <components.DropdownIndicator {...props}>
      <span className="app-select-search-indicator">
        <Search size={15} aria-hidden="true" />
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </components.DropdownIndicator>
  );
}

export function AppSelect(props: AppSelectProps | AppMultiSelectProps) {
  const {
    id,
    ariaLabel,
    options,
    value,
    onChange,
    placeholder = "Chọn…",
    isDisabled = false,
    isClearable = false,
    isSearchable = false,
    showSearchIcon = true,
    menuRequiresSearch = false,
    onSearchInputChange,
    isLoading = false,
    noOptionsMessage = "Không có kết quả phù hợp",
    hideMultiValueTags = false,
    size,
    isMulti = false,
  } = props;
  const generatedId = useId();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [searchInput, setSearchInput] = useState("");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() =>
      setPortalTarget(document.body),
    );
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const selected = isMulti
    ? options.filter((option) => (value as string[]).includes(option.value))
    : (options.find((option) => option.value === String(value)) ?? null);
  return (
    <Select<AppSelectOption, boolean>
      inputId={id ?? generatedId}
      instanceId={id ?? generatedId}
      aria-label={ariaLabel}
      className={`app-select${isMulti ? " app-select--multi" : ""}${size === "sm" ? " app-select--sm" : ""}`}
      classNamePrefix="app-select"
      options={options}
      value={selected}
      isMulti={isMulti}
      closeMenuOnSelect={!isMulti}
      inputValue={menuRequiresSearch ? searchInput : undefined}
      onInputChange={(inputValue, actionMeta: InputActionMeta) => {
        if (actionMeta.action === "input-change") {
          if (menuRequiresSearch) setSearchInput(inputValue);
          onSearchInputChange?.(inputValue);
        }
        return inputValue;
      }}
      onChange={(option) => {
        if (isMulti) {
          (onChange as AppMultiSelectProps["onChange"])(
            (option as readonly AppSelectOption[] | null)?.map(
              (item) => item.value,
            ) ?? [],
          );
        } else {
          (onChange as AppSelectProps["onChange"])(
            (option as AppSelectOption | null)?.value ?? "",
          );
        }
      }}
      menuIsOpen={menuRequiresSearch ? Boolean(searchInput.trim()) : undefined}
      onMenuClose={() => {
        if (menuRequiresSearch) {
          setSearchInput("");
          onSearchInputChange?.("");
        }
      }}
      placeholder={placeholder}
      noOptionsMessage={() => noOptionsMessage}
      loadingMessage={() => "Đang tải…"}
      isLoading={isLoading}
      isDisabled={isDisabled}
      isClearable={isClearable}
      isSearchable={isSearchable}
      filterOption={(option, inputValue) =>
        matchesSearchQuery(option.label, inputValue)
      }
      formatOptionLabel={(option) => {
        const presentation =
          option.presentation ??
          (option.sku && option.productName
            ? {
                kind: "management-product" as const,
                sku: option.sku,
                name: option.productName,
              }
            : undefined);
        return presentation ? (
          <PickerOptionContent presentation={presentation} />
        ) : (
          option.label
        );
      }}
      components={{
        ...(isSearchable && showSearchIcon
          ? { DropdownIndicator: SearchDropdownIndicator }
          : {}),
        ...(hideMultiValueTags ? { MultiValue: () => null } : {}),
      }}
      menuPortalTarget={portalTarget ?? undefined}
      menuPosition={portalTarget ? "fixed" : "absolute"}
      styles={styles}
      classNames={{
        control: () => "app-select-control",
        menu: () => "app-select-menu",
        option: () => "app-select-option",
        multiValue: () => "app-select-multi-value",
      }}
    />
  );
}
