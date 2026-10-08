"use client";

import { AppInput } from "@/components/app-input";

type Props = {
  value: number | string;
  onChange: (value: string) => void;
  min?: number;
  step?: number;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  id?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
};

const formatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 3,
  useGrouping: true,
});

export function NumberInputField({
  value,
  onChange,
  min = 0,
  step = 1,
  className = "field",
  style,
  ariaLabel,
  id,
  onKeyDown,
}: Props) {
  const rawValue = String(value);
  const display =
    rawValue === "" || rawValue === "-" || rawValue.endsWith(".")
      ? rawValue
      : Number.isFinite(Number(value))
        ? formatter.format(Number(value))
        : rawValue;
  return (
    <AppInput
      id={id}
      className={className}
      style={style}
      inputMode="decimal"
      aria-label={ariaLabel}
      value={display}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const raw = event.target.value
          .replace(/,/g, "")
          .replace(/[^\d.-]/g, "");
        if (raw === "" || raw === "-" || raw.endsWith(".")) {
          onChange(raw);
          return;
        }
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        onChange(String(Math.max(min, parsed)));
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        if (value === "" || value === "-") onChange(String(min));
      }}
      step={step}
    />
  );
}
