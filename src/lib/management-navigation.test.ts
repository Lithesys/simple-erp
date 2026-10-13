import { describe, expect, it } from "vitest";
import {
  orderDetailsHref,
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
