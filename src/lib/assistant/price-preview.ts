import type { PriceList, Product } from "@/lib/types";
import { ASSISTANT_PRICE_UPDATE_QUERY_ROWS } from "./limits";
import { calculateAssistantPrice, type PriceOperation } from "./price";

export type AssistantPriceChange = {
  product_id: string;
  price_list_id: string;
  expected_price: number | null;
  expected_source_price?: number | null;
  next_price: number;
  product_name: string;
  list_name: string;
};

export function buildAssistantPricePreview(input: {
  products: Product[];
  priceLists: PriceList[];
  selectedProductIds: Set<string>;
  selectedPriceListIds: Set<string>;
  operation: PriceOperation;
  value: number;
  sourcePriceListId: string;
}) {
  const rows: AssistantPriceChange[] = [];
  let skippedMissingPriceCount = 0;
  if (!Number.isFinite(input.value)) return { rows, skippedMissingPriceCount };

  for (const product of input.products) {
    if (!input.selectedProductIds.has(product.id)) continue;
    for (const priceList of input.priceLists) {
      if (!input.selectedPriceListIds.has(priceList.id)) continue;
      // Stop after one extra row so the caller can detect that the 100-row limit was exceeded.
      if (rows.length >= ASSISTANT_PRICE_UPDATE_QUERY_ROWS)
        return { rows, skippedMissingPriceCount };
      const current =
        product.product_prices?.find(
          (price) => price.price_list_id === priceList.id,
        )?.price ?? null;
      const usesSource =
        input.operation === "source_plus_amount" ||
        input.operation === "source_minus_amount";
      const source = usesSource
        ? (product.product_prices?.find(
            (price) => price.price_list_id === input.sourcePriceListId,
          )?.price ?? null)
        : null;
      if (usesSource && source === null) {
        skippedMissingPriceCount += 1;
        continue;
      }
      if (current === null && input.operation !== "set_price" && !usesSource) {
        skippedMissingPriceCount += 1;
        continue;
      }
      try {
        rows.push({
          product_id: product.id,
          price_list_id: priceList.id,
          expected_price: current,
          expected_source_price: source,
          next_price: calculateAssistantPrice(
            usesSource ? source : current,
            input.operation,
            input.value,
          ),
          product_name: product.name,
          list_name: priceList.name,
        });
      } catch {
        return { rows: [], skippedMissingPriceCount };
      }
    }
  }
  return { rows, skippedMissingPriceCount };
}
