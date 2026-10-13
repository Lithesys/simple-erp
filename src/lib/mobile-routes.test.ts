import { describe, expect, it } from "vitest";
import {
  getResponsiveRoute,
  toDesktopRoute,
  toMobileRoute,
} from "./mobile-routes";

describe("responsive route mapping", () => {
  it("maps protected management routes to their mobile counterparts", () => {
    expect(toMobileRoute("/management/products")).toBe(
      "/mobile/management/products",
    );
  });

  it("preserves nested path segments in both directions", () => {
    expect(toMobileRoute("/management/products/example")).toBe(
      "/mobile/management/products/example",
    );
    expect(toDesktopRoute("/mobile/management/products/example")).toBe(
      "/management/products/example",
    );
  });

  it("selects a route for the current viewport and leaves unknown routes alone", () => {
    expect(getResponsiveRoute("/management/orders", true)).toBe(
      "/mobile/management/orders",
    );
    expect(getResponsiveRoute("/mobile/management/orders", false)).toBe(
      "/management/orders",
    );
    expect(toMobileRoute("/settings")).toBeNull();
  });
});
