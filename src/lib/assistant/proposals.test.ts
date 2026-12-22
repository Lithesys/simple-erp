import { describe, expect, it } from "vitest";
import {
  isExplicitAllProductsRequest,
  isExplicitAllPriceListsRequest,
  inferExactCategoryFromAllKindsRequest,
  inferCountedProductQuery,
  inferProductFamilyQuery,
  inferPriceOperationFromText,
  normalizeOrderProposal,
  normalizePriceProposal,
  partitionAvailableItems,
  splitExplicitProductQueries,
} from "./proposals";

describe("assistant proposal validation", () => {
  it("resolves counted product families and explicit all-price-list scope", () => {
    expect(
      inferCountedProductQuery("Tăng tất cả bảng giá của 2 loại Nuti lên 1k"),
    ).toEqual({ count: 2, query: "Nuti" });
    expect(
      inferCountedProductQuery("Tăng giá của hai loại Nuti cộng thêm 1k"),
    ).toEqual({ count: 2, query: "Nuti" });
    expect(inferCountedProductQuery("Tăng giá Nuti lên 1k")).toBeNull();
    expect(
      inferCountedProductQuery("Tăng giá của 2 loại Nuti thêm một nghìn"),
    ).toEqual({ count: 2, query: "Nuti" });
    expect(
      inferCountedProductQuery("Tăng giá của mười lăm loại Nuti thêm 1k"),
    ).toEqual({ count: 15, query: "Nuti" });
    expect(
      inferCountedProductQuery("Tăng giá của hai mươi loại Nuti thêm 1k"),
    ).toEqual({ count: 20, query: "Nuti" });
    expect(
      inferCountedProductQuery("Tang gia cua hai muoi loai Nuti them 1k"),
    ).toEqual({ count: 20, query: "Nuti" });
    expect(
      inferCountedProductQuery("Tăng giá của hai trăm loại Nuti thêm 1k"),
    ).toBeNull();
    expect(inferProductFamilyQuery("Tăng tất cả các loại Nuti lên 1k")).toEqual(
      { query: "Nuti" },
    );
    expect(
      isExplicitAllPriceListsRequest("Tăng tất cả bảng giá của Nuti thêm 1k"),
    ).toBe(true);
    expect(isExplicitAllPriceListsRequest("Tăng bảng giá Giá sĩ thêm 1k")).toBe(
      false,
    );
  });

  it("recognizes common Vietnamese price-update wording", () => {
    expect(inferPriceOperationFromText("Tăng giá Nuti thêm 1k")).toBe(
      "increase_amount",
    );
    expect(
      inferPriceOperationFromText("Nâng tất cả bảng giá của Nuti lên 1k"),
    ).toBe("increase_amount");
    expect(inferPriceOperationFromText("Giảm giá chung 5% cho Nuti")).toBe(
      "decrease_percent",
    );
    expect(inferPriceOperationFromText("Đặt giá Nuti thành 50k")).toBe(
      "set_price",
    );
    expect(
      inferPriceOperationFromText("Giá chung cao hơn giá sỉ 500 đồng"),
    ).toBe("source_plus_amount");
    expect(
      inferPriceOperationFromText("Giá chung thấp hơn giá sỉ 500 đồng"),
    ).toBe("source_minus_amount");
    expect(inferPriceOperationFromText("Điều chỉnh giá Nuti")).toBeNull();
  });

  it("splits explicit multiple product names without splitting one family query", () => {
    expect(splitExplicitProductQueries("Nuti Dâu và Nuti Cam")).toEqual([
      "Nuti Dâu",
      "Nuti Cam",
    ]);
    expect(splitExplicitProductQueries("SKU-01, SKU-02")).toEqual([
      "SKU-01",
      "SKU-02",
    ]);
    expect(splitExplicitProductQueries("Nuti")).toEqual(["Nuti"]);
    expect(splitExplicitProductQueries("")).toEqual([""]);
  });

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
