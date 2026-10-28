import { describe, expect, it } from "vitest";
import {
  aggregateProductAnalysis,
  allocateOrderDiscount,
  buildProductComboSuggestions,
  type ProductAnalysisLine,
} from "./product-analysis";

function line(
  overrides: Partial<ProductAnalysisLine> = {},
): ProductAnalysisLine {
  return {
    id: "line-1",
    order_id: "order-1",
    product_id: "product-1",
    product_name: "Trà xanh",
    current_product_name: "Trà xanh",
    quantity: 1,
    line_total: 100,
    stock: 8,
    unit_cost: 20,
    created_at: "2026-10-28T03:00:00.000Z",
    order_discount: 0,
    ...overrides,
  };
}

describe("product analysis metrics", () => {
  it("allocates order discounts by largest remainder and preserves the total", () => {
    expect(allocateOrderDiscount([100, 200], 100)).toEqual([33, 67]);
    expect(allocateOrderDiscount([1, 1], 1)).toEqual([1, 0]);
    expect(allocateOrderDiscount([100, 200], 500)).toEqual([100, 200]);
  });

  it("aggregates net revenue and leaves profit unavailable when a cost snapshot is missing", () => {
    const products = aggregateProductAnalysis([
      line({
        id: "line-1",
        line_total: 100,
        order_discount: 30,
        unit_cost: 20,
      }),
      line({
        id: "line-2",
        product_id: "product-2",
        product_name: "Cà phê",
        line_total: 200,
        order_discount: 30,
        unit_cost: null,
      }),
    ]);

    expect(products).toEqual([
      expect.objectContaining({
        key: "product:product-1",
        revenue: 90,
        gross_profit: 70,
      }),
      expect.objectContaining({
        key: "product:product-2",
        revenue: 180,
        gross_profit: null,
      }),
    ]);
  });

  it("counts each product pair once per completed order", () => {
    const combos = buildProductComboSuggestions([
      line({
        id: "line-1",
        product_id: "a",
        product_name: "A",
        current_product_name: "A",
      }),
      line({
        id: "line-2",
        product_id: "a",
        product_name: "A",
        current_product_name: "A",
        quantity: 2,
      }),
      line({
        id: "line-3",
        product_id: "b",
        product_name: "B",
        current_product_name: "B",
      }),
      line({
        id: "line-4",
        order_id: "order-2",
        product_id: "a",
        product_name: "A",
        current_product_name: "A",
      }),
      line({
        id: "line-5",
        order_id: "order-2",
        product_id: "b",
        product_name: "B",
        current_product_name: "B",
      }),
    ]);

    expect(combos).toEqual([
      expect.objectContaining({
        first_product: "A",
        second_product: "B",
        co_order_count: 2,
      }),
    ]);
  });
});
