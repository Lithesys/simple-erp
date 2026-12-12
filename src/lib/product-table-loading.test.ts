import { describe, expect, it } from "vitest";
import { shouldShowProductTableRefreshOverlay } from "./product-table-loading";

describe("product table refresh feedback", () => {
  it("shows the overlay for user-requested refreshes", () => {
    expect(shouldShowProductTableRefreshOverlay("user-request")).toBe(true);
  });

  it("keeps initial and cache-driven refreshes non-blocking", () => {
    expect(shouldShowProductTableRefreshOverlay("background-sync")).toBe(false);
  });
});
