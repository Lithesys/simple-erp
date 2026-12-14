import { describe, expect, it } from "vitest";
import {
  canNavigateDateRangeCalendarMonth,
  getDateRangeCalendarYears,
  getInitialDateRangeCalendarMonths,
} from "./date-range-calendar-navigation";

describe("date range calendar navigation", () => {
  const currentDate = new Date(2026, 11, 14, 12);

  it("offers year options from 2025 through the current year", () => {
    expect(getDateRangeCalendarYears(currentDate)).toEqual([2025, 2026]);
  });

  it("keeps the initial two calendar months within the year selector range", () => {
    expect(getInitialDateRangeCalendarMonths(currentDate, currentDate)).toEqual(
      {
        left: new Date(2026, 10, 1, 12),
        right: new Date(2026, 11, 1, 12),
      },
    );
  });

  it("allows each calendar to navigate independently within its year bounds", () => {
    expect(
      canNavigateDateRangeCalendarMonth(new Date(2025, 0, 1), -1, currentDate),
    ).toBe(false);
    expect(
      canNavigateDateRangeCalendarMonth(new Date(2026, 11, 1), 1, currentDate),
    ).toBe(false);
    expect(
      canNavigateDateRangeCalendarMonth(new Date(2026, 10, 1), 1, currentDate),
    ).toBe(true);
  });
});
