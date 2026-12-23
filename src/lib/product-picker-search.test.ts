import { describe, expect, it } from "vitest";
import { getProductPickerSearchState } from "./product-picker-search";

describe("product picker search state", () => {
  const products = [
    { id: "1", sku: "LDL-1", name: "Nước cam" },
    { id: "2", sku: "LDL-2", name: "Nước dâu" },
  ];

  it("shows local matches while the server query is waiting to settle", () => {
    expect(
      getProductPickerSearchState(products, "Nước dâu", "Nước "),
    ).toEqual({
      isPending: true,
      results: [products[1]],
    });
  });

  it("shows POS-matched products after the query settles", () => {
    expect(
      getProductPickerSearchState(products, "nuoc dau", "nuoc dau"),
    ).toEqual({
      isPending: false,
      results: [products[1]],
    });
  });
});
