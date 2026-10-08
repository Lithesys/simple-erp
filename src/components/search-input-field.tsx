"use client";

import { forwardRef } from "react";
import { Search, X } from "lucide-react";
import { AppButton } from "@/components/app-button";
import { AppInput } from "@/components/app-input";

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
        <AppInput
          {...props}
          ref={ref}
          className="field"
          iconLeft={<Search size={15} />}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {value && onClear && (
          <AppButton
            variant="ghost"
            type="button"
            className="search-clear-button"
            aria-label="Xóa nội dung tìm kiếm"
            onClick={onClear}
          >
            <X size={15} />
          </AppButton>
        )}
      </label>
    );
  },
);
