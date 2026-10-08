import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  getReportingRangeBounds,
  summarizeDashboardOrders,
} from "./dashboard-metrics";

describe("dashboard metrics", () => {
  it("uses an exclusive next-day boundary for the selected local date range", () => {
    expect(getReportingRangeBounds("2026-10-06", "2026-10-08")).toEqual({
      start: "2026-10-06T00:00:00+07:00",
      endExclusive: "2026-10-09T00:00:00+07:00",
    });
  });

  it("advances dates across month, year, and leap-day boundaries", () => {
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("totals revenue, order count, and available profit snapshots", () => {
    expect(
      summarizeDashboardOrders([
        { total: 125_000, order_profit_snapshots: { profit: 28_000 } },
        { total: 75_000, order_profit_snapshots: null },
      ]),
    ).toEqual({ revenue: 200_000, orderCount: 2, profit: 28_000 });
  });
});
