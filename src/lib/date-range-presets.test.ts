import { describe, expect, it } from "vitest";
import { getDateRangePresets } from "./date-range-presets";

function presetMap(now: string) {
  return Object.fromEntries(
    getDateRangePresets(new Date(now)).map(({ label, start, end }) => [
      label,
      { start, end },
    ]),
  );
}

describe("getDateRangePresets", () => {
  it("creates calendar day, week, month, and year ranges in the app timezone", () => {
    const presets = presetMap("2026-10-29T16:30:00.000Z");

    expect(presets["Hôm nay"]).toEqual({
      start: "2026-10-29",
      end: "2026-10-29",
    });
    expect(presets["Hôm qua"]).toEqual({
      start: "2026-10-28",
      end: "2026-10-28",
    });
    expect(presets["Tuần này"]).toEqual({
      start: "2026-10-26",
      end: "2026-10-29",
    });
    expect(presets["Tháng này"]).toEqual({
      start: "2026-10-01",
      end: "2026-10-29",
    });
    expect(presets["Năm này (dương lịch)"]).toEqual({
      start: "2026-01-01",
      end: "2026-10-29",
    });
    expect(presets["Năm trước (dương lịch)"]).toEqual({
      start: "2025-01-01",
      end: "2025-12-31",
    });
  });

  it("returns adjacent lunar year ranges without gaps or overlaps", () => {
    const presets = presetMap("2026-10-29T16:30:00.000Z");
    const thisLunarYear = presets["Năm này (âm lịch)"];
    const previousLunarYear = presets["Năm trước (âm lịch)"];
    const dayAfterPreviousYear = new Date(
      `${previousLunarYear.end}T00:00:00.000Z`,
    );
    dayAfterPreviousYear.setUTCDate(dayAfterPreviousYear.getUTCDate() + 1);

    expect(thisLunarYear.start).toBe("2026-02-17");
    expect(previousLunarYear.end).toBe("2026-02-16");
    expect(dayAfterPreviousYear.toISOString().slice(0, 10)).toBe(
      thisLunarYear.start,
    );
    expect(thisLunarYear.start <= "2026-10-29").toBe(true);
    expect(thisLunarYear.end > "2026-10-29").toBe(true);
  });

  it("finds lunar year ranges when the current date is before Lunar New Year", () => {
    const presets = presetMap("2026-01-15T16:30:00.000Z");

    expect(presets["Năm này (âm lịch)"]).toEqual({
      start: "2025-01-29",
      end: "2026-02-16",
    });
    expect(presets["Năm trước (âm lịch)"]).toEqual({
      start: "2024-02-10",
      end: "2025-01-28",
    });
  });

  it("works on browsers without Array.findLastIndex", () => {
    const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, "findLastIndex");
    Object.defineProperty(Array.prototype, "findLastIndex", {
      configurable: true,
      value: undefined,
    });

    try {
      expect(presetMap("2026-01-15T16:30:00.000Z")["Năm này (âm lịch)"]).toEqual({
        start: "2025-01-29",
        end: "2026-02-16",
      });
    } finally {
      if (descriptor) {
        Object.defineProperty(Array.prototype, "findLastIndex", descriptor);
      } else {
        Reflect.deleteProperty(Array.prototype, "findLastIndex");
      }
    }
  });
});
