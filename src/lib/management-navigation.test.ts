import { describe, expect, it } from "vitest";
import {
  mobileDetailReturnHref,
  mobileOrderDetailsHref,
  mobileProductDetailsHref,
  orderDetailsHref,
  productManagementListHref,
  productDetailsHref,
  purchaseOrderDetailsHref,
} from "./management-navigation";

describe("management detail navigation", () => {
  it("filters the product list and requests its detail row", () => {
    expect(productDetailsHref("SKU 10", "product-id")).toBe(
      "/management/products?q=SKU+10&openProduct=product-id",
    );
  });

  it("targets the source order, status, and local document date", () => {
    expect(orderDetailsHref("order-id", "HD/10", "2026-10-12")).toBe(
      "/management/orders?orderId=order-id&status=all&invoice=HD%2F10&from=2026-10-12&to=2026-10-12",
    );
  });

  it("opens a purchase order with all statuses included", () => {
    expect(purchaseOrderDetailsHref("purchase-id", "PN-10")).toBe(
      "/management/purchase?purchaseOrderId=purchase-id&status=all&q=PN-10",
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
  it("builds product and order detail paths from encoded ids", () => {
    expect(mobileProductDetailsHref("product-1")).toBe(
      "/mobile/product/product-1",
    );
    expect(mobileOrderDetailsHref("order/1")).toBe("/mobile/order/order%2F1");
  });

  it("retains only same-app mobile return paths", () => {
    expect(
      mobileDetailReturnHref(
        "?returnTo=%2Fmobile%2Fmanagement%2Fproducts%3Fq%3Dtea",
        "/mobile/management/products",
      ),
    ).toBe("/mobile/management/products?q=tea");
    expect(
      mobileDetailReturnHref(
        "?returnTo=https%3A%2F%2Fevil.invalid",
        "/fallback",
      ),
    ).toBe("/fallback");
  });
});
