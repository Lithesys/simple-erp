'use client';

import { useEffect, useId, useState } from 'react';
import Select, { type GroupBase, type StylesConfig } from 'react-select';
import { components, type InputProps } from 'react-select';
import { Search } from 'lucide-react';

export type AppSelectOption = { value: string; label: string };

type AppSelectProps = {
  id?: string;
  ariaLabel: string;
  options: AppSelectOption[];
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  isDisabled?: boolean;
  isClearable?: boolean;
  isSearchable?: boolean;
};

const styles: StylesConfig<AppSelectOption, false, GroupBase<AppSelectOption>> = {
  control: (base, state) => ({
    ...base,
    minHeight: 32,
    height: 32,
    borderColor: state.isFocused ? 'var(--primary)' : 'var(--border)',
    borderRadius: 'var(--radius-input)',
    backgroundColor: state.isDisabled ? 'var(--surface-subtle)' : 'var(--surface)',
    boxShadow: state.isFocused ? 'var(--shadow-focus)' : 'none',
    '&:hover': { borderColor: 'var(--primary)' },
  }),
  valueContainer: (base) => ({ ...base, height: 30, padding: '0 9px', fontSize: 12 }),
  input: (base) => ({ ...base, margin: 0, padding: 0, fontSize: 12 }),
  singleValue: (base) => ({ ...base, color: 'var(--text-primary)', fontSize: 12 }),
  placeholder: (base) => ({ ...base, color: 'var(--text-secondary)', fontSize: 12 }),
  indicatorsContainer: (base) => ({ ...base, height: 30 }),
  indicatorSeparator: () => ({ display: 'none' }),
  dropdownIndicator: (base) => ({ ...base, padding: 5, color: 'var(--text-secondary)' }),
  clearIndicator: (base) => ({ ...base, padding: 5, color: 'var(--text-secondary)' }),
  menu: (base) => ({
    ...base,
    zIndex: 80,
    marginTop: 4,
    overflow: 'hidden',
    border: '1px solid var(--border)',
    borderRadius: 8,
    backgroundColor: 'var(--surface)',
    boxShadow: 'var(--shadow-card)',
  }),
  menuList: (base) => ({ ...base, padding: 4, maxHeight: 260 }),
  menuPortal: (base) => ({ ...base, zIndex: 80 }),
  option: (base, state) => ({
    ...base,
    minHeight: 32,
    padding: '7px 9px',
    borderRadius: 5,
    fontSize: 12,
    color: state.isSelected ? 'var(--surface)' : 'var(--text-primary)',
    backgroundColor: state.isSelected
      ? 'var(--primary)'
      : state.isFocused
        ? 'var(--primary-subtle)'
        : 'transparent',
    cursor: 'pointer',
  }),
};

function SearchInput(props: InputProps<AppSelectOption, false, GroupBase<AppSelectOption>>) {
  return <div className="app-select-search-input">
    <Search size={15} aria-hidden="true" />
    <components.Input {...props} />
  </div>;
}

export function AppSelect({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  placeholder = 'Chọn…',
  isDisabled = false,
  isClearable = false,
  isSearchable = false,
}: AppSelectProps) {
  const generatedId = useId();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => setPortalTarget(document.body), []);

  const selected = options.find((option) => option.value === String(value)) ?? null;
  return (
    <Select<AppSelectOption, false>
      inputId={id ?? generatedId}
      instanceId={id ?? generatedId}
      aria-label={ariaLabel}
      className="app-select"
      classNamePrefix="app-select"
      options={options}
      value={selected}
      onChange={(option) => onChange(option?.value ?? '')}
      placeholder={placeholder}
      isDisabled={isDisabled}
      isClearable={isClearable}
      isSearchable={isSearchable}
      components={isSearchable ? { Input: SearchInput } : undefined}
      menuPortalTarget={portalTarget ?? undefined}
      menuPosition={portalTarget ? 'fixed' : 'absolute'}
      styles={styles}
    />
  );
}
