"use client";

import { useEffect, useRef, useState } from "react";
import { todayLocal } from "@/lib/format";

type DateRangeInputProps = {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
};

type JQueryPluginInput = {
  daterangepicker: (options: Record<string, unknown>) => void;
  on: (events: string, callback: (...args: any[]) => void) => void;
  off: (events: string) => void;
  data: (
    key: string,
  ) =>
    | {
        remove?: () => void;
        setStartDate?: (date: any) => void;
        setEndDate?: (date: any) => void;
      }
    | undefined;
};

export function DateRangeInput({
  start,
  end,
  onChange,
  placeholder = "Chọn khoảng thời gian",
  ariaLabel,
  className = "field date-range-field",
}: DateRangeInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const jqueryRef = useRef<
    ((element: HTMLElement) => JQueryPluginInput) | null
  >(null);
  const momentRef = useRef<any>(null);
  const rangeRef = useRef({ start, end });
  const onChangeRef = useRef(onChange);
  const [ready, setReady] = useState(false);
  rangeRef.current = { start, end };
  onChangeRef.current = onChange;

  useEffect(() => {
    let active = true;
    let wrapped: JQueryPluginInput | null = null;

    async function attachPicker() {
      const [{ default: jquery }, { default: moment }] = await Promise.all([
        import("jquery"),
        import("moment"),
      ]);
      if (!active || !inputRef.current) return;

      jqueryRef.current = jquery as unknown as (
        element: HTMLElement,
      ) => JQueryPluginInput;
      momentRef.current = moment;
      moment.locale("vi");
      const globals = window as Window & {
        jQuery?: unknown;
        $?: unknown;
        moment?: unknown;
      };
      globals.jQuery = jquery;
      globals.$ = jquery;
      globals.moment = moment;
      await import("daterangepicker");
      if (!active || !inputRef.current) return;

      wrapped = jquery(inputRef.current) as unknown as JQueryPluginInput;
      const initialStart = rangeRef.current.start || todayLocal();
      const initialEnd = rangeRef.current.end || initialStart;
      wrapped.daterangepicker({
        startDate: moment(initialStart, "YYYY-MM-DD"),
        endDate: moment(initialEnd, "YYYY-MM-DD"),
        autoUpdateInput: false,
        showDropdowns: true,
        alwaysShowCalendars: true,
        linkedCalendars: false,
        opens: "left",
        drops: "down",
        locale: {
          format: "DD/MM/YYYY",
          separator: " – ",
          applyLabel: "Áp dụng",
          cancelLabel: "Xóa",
          customRangeLabel: "Tùy chọn",
          daysOfWeek: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
          monthNames: [
            "Tháng 1",
            "Tháng 2",
            "Tháng 3",
            "Tháng 4",
            "Tháng 5",
            "Tháng 6",
            "Tháng 7",
            "Tháng 8",
            "Tháng 9",
            "Tháng 10",
            "Tháng 11",
            "Tháng 12",
          ],
          firstDay: 1,
        },
      });
      wrapped.on("apply.daterangepicker", (_event, picker) => {
        const nextStart = picker.startDate.format("YYYY-MM-DD");
        const nextEnd = picker.endDate.format("YYYY-MM-DD");
        if (inputRef.current) {
          inputRef.current.value =
            picker.startDate.format("DD/MM/YYYY") +
            " – " +
            picker.endDate.format("DD/MM/YYYY");
        }
        onChangeRef.current(nextStart, nextEnd);
      });
      wrapped.on("cancel.daterangepicker", () => {
        if (inputRef.current) inputRef.current.value = "";
        onChangeRef.current("", "");
      });
      setReady(true);
    }

    void attachPicker();
    return () => {
      active = false;
      wrapped?.off("apply.daterangepicker");
      wrapped?.off("cancel.daterangepicker");
      wrapped?.data("daterangepicker")?.remove?.();
      jqueryRef.current = null;
    };
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    const jquery = jqueryRef.current;
    if (!input || !jquery || !ready || !momentRef.current) return;
    const wrapped = jquery(input);
    const picker = wrapped.data("daterangepicker");
    if (start && end) {
      const moment = momentRef.current;
      input.value =
        moment(start, "YYYY-MM-DD").format("DD/MM/YYYY") +
        " – " +
        moment(end, "YYYY-MM-DD").format("DD/MM/YYYY");
      picker?.setStartDate?.(moment(start, "YYYY-MM-DD"));
      picker?.setEndDate?.(moment(end, "YYYY-MM-DD"));
    } else {
      input.value = "";
    }
  }, [start, end, ready]);

  return (
    <input
      ref={inputRef}
      className={className}
      type="text"
      readOnly
      placeholder={placeholder}
      aria-label={ariaLabel}
    />
  );
}
