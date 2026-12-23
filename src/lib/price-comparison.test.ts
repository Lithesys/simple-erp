import { describe, expect, it } from "vitest";
import { comparePriceTables } from "./price-comparison";

describe("comparePriceTables", () => {
  it("detects numeric price differences after matching normalized names", () => {
    const result = comparePriceTables(
      [{ productName: "  Bí   lon ", prices: { general: 142_000 } }],
      [{ productName: "bí lon", prices: { general: 141_000 } }],
    );

    expect(result.differences).toEqual([
      {
        productName: "Bí   lon",
        priceKey: "general",
        leftPrice: 142_000,
        rightPrice: 141_000,
      },
    ]);
    expect(result.onlyInLeft).toEqual([]);
    expect(result.onlyInRight).toEqual([]);
  });

  it("treats a blank price as different from an explicit zero", () => {
    const result = comparePriceTables(
      [{ productName: "Huda cao KM", prices: { delivery: null, wholesale: undefined } }],
      [{ productName: "HUDA CAO KM", prices: { delivery: 0, wholesale: 0 } }],
    );

    expect(result.differences).toEqual([
      {
        productName: "Huda cao KM",
        priceKey: "delivery",
        leftPrice: null,
        rightPrice: 0,
      },
      {
        productName: "Huda cao KM",
        priceKey: "wholesale",
        leftPrice: null,
        rightPrice: 0,
      },
    ]);
  });

  it("reports unmatched rows and prefers product IDs when available", () => {
    const result = comparePriceTables(
      [
        { productId: "sku-1", productName: "Tên cũ", prices: { general: 5 } },
        { productName: "Chỉ bên trái", prices: { general: 1 } },
      ],
      [
        { productId: "sku-1", productName: "Tên mới", prices: { general: 5 } },
        { productName: "Chỉ bên phải", prices: { general: 2 } },
      ],
    );

    expect(result.differences).toEqual([]);
    expect(result.onlyInLeft.map((row) => row.productName)).toEqual([
      "Chỉ bên trái",
    ]);
    expect(result.onlyInRight.map((row) => row.productName)).toEqual([
      "Chỉ bên phải",
    ]);
  });

  it("pairs duplicate names with the closest price set", () => {
    const result = comparePriceTables(
      [
        { productName: "Nước tinh khiết", prices: { general: 15_000 } },
        { productName: "Nước tinh khiết", prices: { general: 27_000 } },
      ],
      [
        { productName: "Nước tinh khiết", prices: { general: 27_000 } },
        { productName: "Nước tinh khiết", prices: { general: 15_000 } },
      ],
    );

    expect(result.differences).toEqual([]);
    expect(result.onlyInLeft).toEqual([]);
    expect(result.onlyInRight).toEqual([]);
  });
});
