import { describe, expect, it } from "vitest";
import {
  isExplicitAllProductsRequest,
  inferExactCategoryFromAllKindsRequest,
  normalizeOrderProposal,
  normalizePriceProposal,
  partitionAvailableItems,
} from "./proposals";

describe("assistant proposal validation", () => {
  it("distinguishes all prices for a named product from all products", () => {
    expect(
      isExplicitAllProductsRequest("Tăng tất cả giá của sản phẩm áo khoác"),
    ).toBe(false);
    expect(isExplicitAllProductsRequest("Tăng giá áo khoác")).toBe(false);
    expect(
      isExplicitAllProductsRequest("Tăng giá cho tất cả các sản phẩm"),
    ).toBe(true);
    expect(isExplicitAllProductsRequest("Nâng toàn bộ mặt hàng")).toBe(true);
    expect(
      isExplicitAllProductsRequest(
        "Tăng tất cả giá của tất cả các loại thuốc lá",
      ),
    ).toBe(false);
    expect(
      normalizePriceProposal({
        product_query: "",
        all_products: true,
        category_query: "",
        target_price_list_queries: [],
        source_price_list_query: "",
        operation: "increase_amount",
        value: 2000,
      }),
    ).toEqual({
      product_query: "",
      all_products: true,
      category_query: "",
      target_price_list_queries: [],
      source_price_list_query: "",
      operation: "increase_amount",
      value: 2000,
    });
    expect(
      normalizePriceProposal({
        product_query: "áo khoác",
        all_products: false,
        category_query: "",
        target_price_list_queries: [],
        source_price_list_query: "",
        operation: "update_everything",
        value: 2000,
      }),
    ).toBeNull();
  });

  it("resolves only the exact category named by an all-kinds request", () => {
    const categories = [
      { id: "parent", name: "Thuốc", parent_id: null },
      { id: "child", name: "Thuốc lá", parent_id: "parent" },
      { id: "sibling", name: "Thuốc lá", parent_id: null },
    ];
    expect(
      inferExactCategoryFromAllKindsRequest(
        "Tăng giá tất cả các loại thuốc lá thêm 500 đồng",
        categories,
      ),
    ).toEqual([categories[1], categories[2]]);
    expect(
      inferExactCategoryFromAllKindsRequest(
        "Tăng giá thuốc lá thêm 500 đồng",
        categories,
      ),
    ).toEqual([]);
  });

  it("limits order lines and normalizes quantities to supported precision", () => {
    expect(
      normalizeOrderProposal({
        customer_query: "Khách A",
        items: [{ product_query: "Sữa tươi", quantity: 1.23456 }],
        note: "Giao buổi chiều",
      }),
    ).toEqual({
      customer_query: "Khách A",
      items: [{ product_query: "Sữa tươi", quantity: 1.235 }],
      note: "Giao buổi chiều",
    });
    expect(
      normalizeOrderProposal({
        customer_query: "",
        items: [{ product_query: "Sữa tươi", quantity: 0 }],
        note: "",
      }),
    ).toBeNull();
    expect(
      normalizeOrderProposal({ customer_query: "", items: [], note: "" }),
    ).toBeNull();
  });

  it("keeps matched order lines and reports missing lines separately", () => {
    const items = [
      { product_query: "Huda cao TT", quantity: 20 },
      { product_query: "bò húc", quantity: 10 },
      { product_query: "ken", quantity: 10 },
    ];
    const firstCandidate = { id: "huda" };
    const lastCandidate = { id: "ken" };

    expect(
      partitionAvailableItems(items, [[firstCandidate], [], [lastCandidate]]),
    ).toEqual({
      available: [
        { item: items[0], candidates: [firstCandidate] },
        { item: items[2], candidates: [lastCandidate] },
      ],
      missing: [items[1]],
    });
    expect(partitionAvailableItems(items, [[], [], []])).toEqual({
      available: [],
      missing: items,
    });
  });
});
