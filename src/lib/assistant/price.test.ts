import { describe, expect, it } from "vitest";
import { calculateAssistantPrice } from "./price";

describe("calculateAssistantPrice", () => {
  it("applies fixed increases and decreases to cents", () => {
    expect(calculateAssistantPrice(12500, "increase_amount", 2000)).toBe(14500);
    expect(calculateAssistantPrice(12500, "decrease_amount", 1200.25)).toBe(
      11299.75,
    );
  });

  it("applies percentages and explicit prices", () => {
    expect(calculateAssistantPrice(999, "increase_percent", 10)).toBe(1098.9);
    expect(calculateAssistantPrice(999, "decrease_percent", 10)).toBe(899.1);
    expect(calculateAssistantPrice(0, "set_price", 75.23)).toBe(75.23);
    expect(calculateAssistantPrice(14250, "source_plus_amount", 500)).toBe(
      14750,
    );
    expect(calculateAssistantPrice(14250, "source_minus_amount", 500)).toBe(
      13750,
    );
  });

  it("rounds to two decimals and rejects negative or invalid prices", () => {
    expect(calculateAssistantPrice(1, "increase_percent", 2)).toBe(1.02);
    expect(() => calculateAssistantPrice(100, "decrease_amount", 101)).toThrow(
      "Giá sau cập nhật",
    );
    expect(() =>
      calculateAssistantPrice(100, "increase_amount", Number.NaN),
    ).toThrow("Giá trị cập nhật");
    expect(() =>
      calculateAssistantPrice(100, "increase_percent", 1001),
    ).toThrow("Tỷ lệ phần trăm");
  });
});
