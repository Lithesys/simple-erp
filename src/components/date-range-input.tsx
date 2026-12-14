"use client";

import { AppInput } from "@/components/app-input";
import { AppButton } from "@/components/app-button";
import { AppSelect } from "@/components/app-select";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DateRangePreset } from "@/lib/date-range-presets";
import {
  canNavigateDateRangeCalendarMonth,
  getDateRangeCalendarYears,
  getInitialDateRangeCalendarMonths,
} from "@/lib/date-range-calendar-navigation";
import type { DateRange, DayPickerProps } from "react-day-picker";
import {
  type CSSProperties,
  type ReactNode,
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const LazyDayPicker = lazy(async () => {
  const [{ DayPicker }, { vi }] = await Promise.all([
    import("react-day-picker"),
    import("react-day-picker/locale/vi"),
  ]);
  return {
    default: (props: DayPickerProps) => <DayPicker {...props} locale={vi} />,
  };
});

const MONTH_NAMES = [
  "Tháng Một",
  "Tháng Hai",
  "Tháng Ba",
  "Tháng Tư",
  "Tháng Năm",
  "Tháng Sáu",
  "Tháng Bảy",
  "Tháng Tám",
  "Tháng Chín",
  "Tháng Mười",
  "Tháng Mười Một",
  "Tháng Mười Hai",
] as const;

function shouldUseNativeDateInputs() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 600px), (pointer: coarse)").matches
  );
}

type DateRangeInputProps = {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  containerClassName?: string;
  calendarFooter?: { left: ReactNode; right: ReactNode };
  popoverPlacement?: "center" | "anchor";
};

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function toIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatRange(start: string, end: string) {
  const format = (value: string) => {
    const date = parseDate(value);
    return date ? new Intl.DateTimeFormat("vi-VN").format(date) : "";
  };
  const formattedStart = format(start);
  const formattedEnd = format(end);
  if (formattedStart && formattedEnd)
    return `${formattedStart} – ${formattedEnd}`;
  return formattedStart || formattedEnd;
}

function formatDateLabel(date?: Date) {
  return date
    ? new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(date)
    : "Chưa chọn";
}

export function DateRangeInput({
  start,
  end,
  onChange,
  placeholder = "Chọn khoảng thời gian",
  ariaLabel,
  className = "field date-range-field",
  containerClassName,
  calendarFooter,
  popoverPlacement = "anchor",
}: DateRangeInputProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const [calendarMonths, setCalendarMonths] = useState(() =>
    getInitialDateRangeCalendarMonths(parseDate(start) ?? new Date()),
  );
  const [mobile, setMobile] = useState(shouldUseNativeDateInputs);
  const [presets, setPresets] = useState<DateRangePreset[]>([]);
  const [popoverPosition, setPopoverPosition] = useState<CSSProperties>();

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const loadPresets = mobile
      ? import("@/lib/date-range-gregorian-presets").then(
          ({ getGregorianDateRangePresets }) => getGregorianDateRangePresets(),
        )
      : import("@/lib/date-range-presets").then(({ getDateRangePresets }) =>
          getDateRangePresets(),
        );
    void loadPresets.then((nextPresets) => {
      if (!cancelled) setPresets(nextPresets);
    });

    return () => {
      cancelled = true;
    };
  }, [open, mobile]);

  useEffect(() => {
    const sync = () => setMobile(shouldUseNativeDateInputs());
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        !rootRef.current?.contains(event.target as Node) &&
        !(event.target as Element)?.closest?.(".date-range-popover")
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || popoverPlacement !== "anchor") return;

    const updatePosition = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(640, window.innerWidth - 24);
      const popoverHeight =
        document
          .querySelector<HTMLElement>(".date-range-popover")
          ?.getBoundingClientRect().height ?? 0;
      const left = Math.min(
        Math.max(12, rect.left),
        window.innerWidth - width - 12,
      );
      const maxTop = Math.max(12, window.innerHeight - popoverHeight - 12);
      const top = Math.max(12, Math.min(rect.bottom + 6, maxTop));
      setPopoverPosition((current) => {
        if (
          current?.top === top &&
          current.left === left &&
          current.right === "auto" &&
          current.transform === "none"
        )
          return current;
        return { top, left, right: "auto", transform: "none" };
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    const popover = document.querySelector<HTMLElement>(".date-range-popover");
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updatePosition);
    if (popover) resizeObserver?.observe(popover);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      resizeObserver?.disconnect();
    };
  }, [open, popoverPlacement, presets.length, mobile]);

  const calendarYears = getDateRangeCalendarYears();
  const calendarYearOptions = calendarYears.map((year) => ({
    value: String(year),
    label: String(year),
  }));
  const openPicker = () => {
    if (open) return;
    const nextRange = { from: parseDate(start), to: parseDate(end) };
    setDraft(nextRange);
    setCalendarMonths(
      getInitialDateRangeCalendarMonths(nextRange.from ?? new Date()),
    );
    setOpen(true);
  };
  const apply = () => {
    if (!draft?.from || !draft.to || draft.from > draft.to) return;
    onChange(toIso(draft.from), toIso(draft.to));
    setOpen(false);
  };
  const updateDraftStart = (value: string) => {
    const from = parseDate(value);
    setDraft((current) => ({
      from,
      to: from && current?.to && from > current.to ? undefined : current?.to,
    }));
  };
  const updateDraftEnd = (value: string) => {
    const to = parseDate(value);
    setDraft((current) => ({
      from:
        to && current?.from && to < current.from ? undefined : current?.from,
      to,
    }));
  };
  const choosePreset = (preset: DateRangePreset) => {
    onChange(preset.start, preset.end);
    setOpen(false);
  };
  const visiblePresets = mobile
    ? presets.filter((preset) => !preset.label.includes("âm lịch"))
    : presets;

  const popover = open && (
    <div
      className={`date-range-popover${mobile ? " date-range-popover--mobile" : ""}`}
      style={popoverPlacement === "anchor" ? popoverPosition : undefined}
      role="dialog"
      aria-label={ariaLabel}
    >
      <div className="date-range-summary" aria-live="polite">
        <span>
          Từ ngày: <strong>{formatDateLabel(draft?.from)}</strong>
        </span>
        <span className="date-range-summary-separator" aria-hidden="true">
          –
        </span>
        <span>
          Đến ngày: <strong>{formatDateLabel(draft?.to)}</strong>
        </span>
      </div>
      {visiblePresets.length > 0 && (
        <div className="date-range-preset-list">
          {visiblePresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => choosePreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
      {mobile ? (
        <div className="date-range-mobile-fields">
          <label>
            Từ ngày
            <AppInput
              type="date"
              aria-label={`${ariaLabel} - từ ngày`}
              value={draft?.from ? toIso(draft.from) : ""}
              onChange={(event) => updateDraftStart(event.currentTarget.value)}
            />
          </label>
          <label>
            Đến ngày
            <AppInput
              type="date"
              aria-label={`${ariaLabel} - đến ngày`}
              value={draft?.to ? toIso(draft.to) : ""}
              onChange={(event) => updateDraftEnd(event.currentTarget.value)}
            />
          </label>
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="date-range-calendar-loading">Đang mở lịch…</div>
          }
        >
          <div className="date-range-calendars">
            {(
              [
                { side: "left", month: calendarMonths.left },
                { side: "right", month: calendarMonths.right },
              ] as const
            ).map(({ side, month }) => {
              const monthName = MONTH_NAMES[month.getMonth()];
              const monthTitle = `${monthName} ${month.getFullYear()}`;
              const setMonth = (nextMonth: Date) =>
                setCalendarMonths((current) => ({
                  ...current,
                  [side]: nextMonth,
                }));

              return (
                <section
                  key={side}
                  className="date-range-calendar-panel"
                  aria-labelledby={`date-range-month-${side}`}
                >
                  <div className="date-range-month-heading">
                    <h2
                      id={`date-range-month-${side}`}
                      className="date-range-month-title"
                    >
                      {monthName}
                    </h2>
                    <div className="date-range-month-year-select">
                      <AppSelect
                        ariaLabel={`Chọn năm cho ${monthTitle}`}
                        options={calendarYearOptions}
                        value={String(month.getFullYear())}
                        onChange={(value) => {
                          const year = Number(value);
                          if (!Number.isInteger(year)) return;
                          setMonth(new Date(year, month.getMonth(), 1, 12));
                        }}
                        isSearchable={false}
                        size="sm"
                      />
                    </div>
                    <div className="date-range-month-navigation">
                      <AppButton
                        type="button"
                        variant="secondary"
                        iconOnly
                        iconLeft={<ChevronLeft size={16} />}
                        className="date-range-month-nav-button"
                        aria-label={`Tháng trước (${monthTitle})`}
                        disabled={!canNavigateDateRangeCalendarMonth(month, -1)}
                        onClick={() => {
                          if (!canNavigateDateRangeCalendarMonth(month, -1))
                            return;
                          setMonth(
                            new Date(
                              month.getFullYear(),
                              month.getMonth() - 1,
                              1,
                              12,
                            ),
                          );
                        }}
                      />
                      <AppButton
                        type="button"
                        variant="secondary"
                        iconOnly
                        iconLeft={<ChevronRight size={16} />}
                        className="date-range-month-nav-button"
                        aria-label={`Tháng sau (${monthTitle})`}
                        disabled={!canNavigateDateRangeCalendarMonth(month, 1)}
                        onClick={() => {
                          if (!canNavigateDateRangeCalendarMonth(month, 1))
                            return;
                          setMonth(
                            new Date(
                              month.getFullYear(),
                              month.getMonth() + 1,
                              1,
                              12,
                            ),
                          );
                        }}
                      />
                    </div>
                  </div>
                  <LazyDayPicker
                    mode="range"
                    weekStartsOn={1}
                    numberOfMonths={1}
                    selected={draft}
                    onSelect={setDraft}
                    resetOnSelect
                    month={month}
                    onMonthChange={setMonth}
                    startMonth={new Date(calendarYears[0], 0, 1, 12)}
                    endMonth={new Date(calendarYears.at(-1)!, 11, 1, 12)}
                    hideNavigation
                    showOutsideDays
                    className="date-range-day-picker date-range-month-calendar"
                  />
                </section>
              );
            })}
          </div>
        </Suspense>
      )}
      {calendarFooter && (
        <div className="date-range-custom-footer">
          {calendarFooter.left}
          {calendarFooter.right}
        </div>
      )}
      <div className="date-range-actions">
        <AppButton
          type="button"
          variant="secondary"
          onClick={() => {
            onChange("", "");
            setOpen(false);
          }}
        >
          Xóa
        </AppButton>
        <AppButton
          type="button"
          variant="primary"
          disabled={!draft?.from || !draft.to || draft.from > draft.to}
          onClick={apply}
        >
          Áp dụng
        </AppButton>
      </div>
    </div>
  );

  return (
    <div
      className={`date-range-input${containerClassName ? ` ${containerClassName}` : ""}`}
      ref={rootRef}
    >
      <AppInput
        className={className}
        type="text"
        readOnly
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        value={formatRange(start, end)}
        onFocus={openPicker}
        onClick={openPicker}
      />
      {popover &&
        (typeof document !== "undefined"
          ? createPortal(popover, document.body)
          : popover)}
    </div>
  );
}
