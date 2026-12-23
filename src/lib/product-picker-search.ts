"use client";

import { useMemo } from "react";
import type { Product } from "./types";
import { useDebounce } from "./debounce";
import { searchProductsLocally } from "./pos-search-cache";

export function getProductPickerSearchState<
  T extends Pick<Product, "name" | "sku">,
>(products: T[], query: string, debouncedQuery: string) {
  const isPending = query.trim() !== debouncedQuery.trim();

  return {
    isPending,
    results: isPending ? [] : searchProductsLocally(products, debouncedQuery),
  };
}

export function useProductPickerSearch<T extends Pick<Product, "name" | "sku">>(
  products: T[],
  query: string,
) {
  const debouncedQuery = useDebounce(query);
  const state = useMemo(
    () => getProductPickerSearchState(products, query, debouncedQuery),
    [debouncedQuery, products, query],
  );

  return { ...state, debouncedQuery };
}
