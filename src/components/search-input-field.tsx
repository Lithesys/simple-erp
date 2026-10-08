"use client";

import { forwardRef } from "react";
import { Search, X } from "lucide-react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
};

export const SearchInputField = forwardRef<HTMLInputElement, Props>(
  function SearchInputField(
    { value, onChange, onClear, className = "", ...props },
    ref,
  ) {
    return (
      <label className={`search-input-field ${className}`}>
        <Search size={15} className="search-input-icon" aria-hidden="true" />
        <input
          {...props}
          ref={ref}
          className="field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {value && onClear && (
          <button
            type="button"
            className="btn btn-quiet"
            aria-label="Xóa nội dung tìm kiếm"
            onClick={onClear}
          >
            <X size={15} />
          </button>
        )}
      </label>
    );
  },
);
