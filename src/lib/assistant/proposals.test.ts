import { describe, expect, it } from "vitest";
import {
  isExplicitAllProductsRequest,
  normalizeOrderProposal,
  normalizePriceProposal,
} from "./proposals";

describe("assistant proposal validation", () => {
  it("distinguishes all prices for a named product from all products", () => {
    expect(isExplicitAllProductsRequest("Tăng tất cả giá của sản phẩm áo khoác")).toBe(false);
    expect(isExplicitAllProductsRequest("Tăng giá áo khoác")).toBe(false);
    expect(isExplicitAllProductsRequest("Tăng giá cho tất cả các sản phẩm")).toBe(true);
    expect(isExplicitAllProductsRequest("Nâng toàn bộ mặt hàng")).toBe(true);
    expect(normalizePriceProposal({
      product_query: "",
      all_products: true,
      operation: "increase_amount",
      value: 2000,
    })).toEqual({ product_query: "", all_products: true, operation: "increase_amount", value: 2000 });
    expect(normalizePriceProposal({
      product_query: "áo khoác",
      all_products: false,
      operation: "update_everything",
      value: 2000,
    })).toBeNull();
  });

  it("limits order lines and normalizes quantities to supported precision", () => {
    expect(normalizeOrderProposal({
      customer_query: "Khách A",
      items: [{ product_query: "Sữa tươi", quantity: 1.23456 }],
      note: "Giao buổi chiều",
    })).toEqual({
      customer_query: "Khách A",
      items: [{ product_query: "Sữa tươi", quantity: 1.235 }],
      note: "Giao buổi chiều",
    });
    expect(normalizeOrderProposal({
      customer_query: "",
      items: [{ product_query: "Sữa tươi", quantity: 0 }],
      note: "",
    })).toBeNull();
    expect(normalizeOrderProposal({ customer_query: "", items: [], note: "" })).toBeNull();
  });
});
