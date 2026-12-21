import { describe, expect, it } from "vitest";
import type { PriceList, Product } from "@/lib/types";
import { buildAssistantPricePreview } from "./price-preview";

const priceLists: PriceList[] = [
  { id: "wholesale", name: "Giá sĩ", is_default: true, is_active: true },
  { id: "common", name: "Giá chung", is_default: false, is_active: true },
  { id: "delivery", name: "Chở đi", is_default: false, is_active: true },
];

function makeProduct(
  id: string,
  name: string,
  basePrice: number,
): Product {
  return {
    id,
    name,
    sku: id.toUpperCase(),
    unit: "Chai",
    stock: 10,
    is_active: true,
    product_prices: priceLists.map((priceList, index) => ({
      price_list_id: priceList.id,
      price: basePrice + index * 1000,
    })),
  };
}

describe("assistant price preview", () => {
  it("builds six changes for two products across all three price lists", () => {
    const products = [
      makeProduct("nuti-dau", "Nuti Dâu", 171_000),
      makeProduct("nuti-cam", "Nuti Cam", 172_000),
    ];
    const preview = buildAssistantPricePreview({
      products,
      priceLists,
      selectedProductIds: new Set(products.map((product) => product.id)),
      selectedPriceListIds: new Set(priceLists.map((priceList) => priceList.id)),
      operation: "increase_amount",
      value: 1000,
      sourcePriceListId: "",
    });

    expect(preview.skippedMissingPriceCount).toBe(0);
    expect(preview.rows).toHaveLength(6);
    expect(
      preview.rows.map((row) => [row.product_name, row.list_name]),
    ).toEqual([
      ["Nuti Dâu", "Giá sĩ"],
      ["Nuti Dâu", "Giá chung"],
      ["Nuti Dâu", "Chở đi"],
      ["Nuti Cam", "Giá sĩ"],
      ["Nuti Cam", "Giá chung"],
      ["Nuti Cam", "Chở đi"],
    ]);
    expect(preview.rows[0]).toMatchObject({
      expected_price: 171_000,
      next_price: 172_000,
    });
  });

  it("uses the source list for a price below the source amount", () => {
    const product = makeProduct("nuti-dau", "Nuti Dâu", 171_000);
    const preview = buildAssistantPricePreview({
      products: [product],
      priceLists,
      selectedProductIds: new Set([product.id]),
      selectedPriceListIds: new Set(["common"]),
      operation: "source_minus_amount",
      value: 500,
      sourcePriceListId: "wholesale",
    });

    expect(preview.rows).toHaveLength(1);
    expect(preview.rows[0]).toMatchObject({
      expected_price: 172_000,
      expected_source_price: 171_000,
      next_price: 170_500,
    });
  });
});
