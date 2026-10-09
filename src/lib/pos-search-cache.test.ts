import { describe, expect, it } from "vitest";
import { matchesCachedCustomerText } from "./pos-search-cache";
import { normalizeSearchText } from "./search";

describe("cached POS customer search", () => {
  it("matches Vietnamese customer names without diacritics", () => {
    const customerText = normalizeSearchText("Nguyễn Thị Đặng 0901234567");

    expect(matchesCachedCustomerText(customerText, "dang nguyen thi")).toBe(
      true,
    );
    expect(matchesCachedCustomerText(customerText, "thi 090123")).toBe(true);
    expect(matchesCachedCustomerText(customerText, "trần")).toBe(false);
  });
});
