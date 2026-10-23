import { describe, expect, it } from "vitest";
import {
  mobileOrderDetailsHref,
  mobileProductDetailsHref,
  orderDetailsHref,
  productManagementListHref,
  productDetailsHref,
  productDetailsHrefForRoute,
  purchaseOrderDetailsHref,
} from "./management-navigation";

describe("management detail navigation", () => {
  it("filters the product list and requests its detail row", () => {
    expect(productDetailsHref("SKU 10", "product-id")).toBe(
      "/management/products?q=SKU+10&id=product-id",
    );
  });

  it("keeps product detail links on the matching desktop or mobile route", () => {
    expect(productDetailsHrefForRoute(false, "SKU 10", "product-id")).toBe(
      "/management/products?q=SKU+10&id=product-id",
    );
    expect(productDetailsHrefForRoute(true, "SKU 10", "product-id")).toBe(
      "/mobile/management/products?id=product-id",
    );
  });

  it("targets the source order, status, and local document date", () => {
    expect(orderDetailsHref("order-id", "HD/10", "2026-10-12")).toBe(
      "/management/orders?id=order-id&status=all&invoice=HD%2F10&from=2026-10-12&to=2026-10-12",
    );
  });

  it("opens a purchase order with all statuses included", () => {
    expect(purchaseOrderDetailsHref("purchase-id", "PN-10")).toBe(
      "/management/purchase?id=purchase-id&status=all&q=PN-10",
    );
  });
});

describe("product management list navigation", () => {
  it("keeps filters on the mobile route while preserving query and hash", () => {
    expect(
      productManagementListHref(
        true,
        new URLSearchParams("sort=name&dir=asc&q=tea"),
        "#table",
      ),
    ).toBe("/mobile/management/products?sort=name&dir=asc&q=tea#table");
  });

  it("keeps desktop filters on the desktop route", () => {
    expect(
      productManagementListHref(false, new URLSearchParams("q=tea")),
    ).toBe("/management/products?q=tea");
  });
});

describe("mobile management detail routes", () => {
  it("builds product and order collection URLs with encoded ids", () => {
    expect(mobileProductDetailsHref("product-1")).toBe(
      "/mobile/management/products?id=product-1",
    );
    expect(mobileOrderDetailsHref("order/1")).toBe(
      "/mobile/management/orders?id=order%2F1",
    );
  });
});
