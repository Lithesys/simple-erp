import { describe, expect, it } from "vitest";
import { getGregorianDateRangePresets } from "./date-range-gregorian-presets";

describe("getGregorianDateRangePresets", () => {
  it("returns only common Gregorian presets without Intl calendar calculations", () => {
    const presets = getGregorianDateRangePresets(new Date("2026-10-29T16:30:00.000Z"));
    const presetMap = Object.fromEntries(
      presets.map(({ label, start, end }) => [label, { start, end }]),
    );

    expect(presets).toHaveLength(7);
    expect(presets.some(({ label }) => label.includes("âm lịch"))).toBe(false);
    expect(presetMap["Hôm nay"]).toEqual({ start: "2026-10-29", end: "2026-10-29" });
    expect(presetMap["Tuần này"]).toEqual({ start: "2026-10-26", end: "2026-10-29" });
    expect(presetMap["Tháng trước"]).toEqual({ start: "2026-09-01", end: "2026-09-30" });
    expect(presetMap["Năm trước (dương lịch)"]).toEqual({ start: "2025-01-01", end: "2025-12-31" });
  });

  it("uses the app timezone boundary when the device is close to midnight", () => {
    const presets = getGregorianDateRangePresets(new Date("2026-10-29T17:00:00.000Z"));

    expect(presets[0]).toEqual({
      label: "Hôm nay",
      start: "2026-10-30",
      end: "2026-10-30",
    });
  });
});
