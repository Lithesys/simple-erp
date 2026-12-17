import type { PriceOperation } from "@/lib/assistant/price";
import type { ProductCategory } from "@/lib/types";

const PRICE_OPERATIONS: PriceOperation[] = [
  "increase_amount",
  "decrease_amount",
  "increase_percent",
  "decrease_percent",
  "set_price",
  "source_plus_amount",
];

export type PriceProposal = {
  product_query: string;
  all_products: boolean;
  category_query: string;
  target_price_list_queries: string[];
  source_price_list_query: string;
  operation: PriceOperation;
  value: number;
};

export type OrderProposal = {
  customer_query: string;
  items: Array<{ product_query: string; quantity: number }>;
  note: string;
};

export function partitionAvailableItems<TItem, TCandidate>(
  items: readonly TItem[],
  candidateGroups: readonly (readonly TCandidate[])[],
) {
  const available: Array<{ item: TItem; candidates: TCandidate[] }> = [];
  const missing: TItem[] = [];

  items.forEach((item, index) => {
    const candidates = [...(candidateGroups[index] ?? [])];
    if (candidates.length) available.push({ item, candidates });
    else missing.push(item);
  });

  return { available, missing };
}

export function isExplicitAllProductsRequest(text: string) {
  return /(?:tất cả|toàn bộ|mọi)(?:\s+(?:các|những))?\s+(?:hàng hóa|sản phẩm|mặt hàng)(?:\s+(?:trong kho|hiện có))?\b/i.test(
    text,
  );
}

export function inferExactCategoryFromAllKindsRequest(
  text: string,
  categories: ProductCategory[],
) {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLocaleLowerCase("vi")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const normalized = normalize(text);
  const cue = normalized.match(/(?:tat ca|toan bo|moi) cac loai\s+/);
  if (!cue || cue.index === undefined) return [];
  const afterCue = normalized.slice(cue.index + cue[0].length);
  const matches = categories.filter((category) => {
    const name = normalize(category.name);
    return name.length > 0 && afterCue.includes(name);
  });
  const longestName = Math.max(
    0,
    ...matches.map((category) => normalize(category.name).length),
  );
  return matches.filter(
    (category) => normalize(category.name).length === longestName,
  );
}

export function normalizePriceProposal(
  value: Record<string, unknown>,
): PriceProposal | null {
  if (
    typeof value.product_query !== "string" ||
    typeof value.all_products !== "boolean" ||
    typeof value.category_query !== "string" ||
    !Array.isArray(value.target_price_list_queries) ||
    value.target_price_list_queries.some((item) => typeof item !== "string") ||
    typeof value.source_price_list_query !== "string" ||
    !PRICE_OPERATIONS.includes(value.operation as PriceOperation) ||
    typeof value.value !== "number" ||
    !Number.isFinite(value.value)
  )
    return null;
  return {
    product_query: value.product_query.trim().slice(0, 120),
    all_products: value.all_products,
    category_query: value.category_query.trim().slice(0, 120),
    target_price_list_queries: value.target_price_list_queries
      .map((item) => item.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 10),
    source_price_list_query: value.source_price_list_query.trim().slice(0, 120),
    operation: value.operation as PriceOperation,
    value: value.value,
  };
}

export function normalizeOrderProposal(
  value: Record<string, unknown>,
): OrderProposal | null {
  if (
    typeof value.customer_query !== "string" ||
    !Array.isArray(value.items) ||
    value.items.length < 1 ||
    value.items.length > 20 ||
    typeof value.note !== "string"
  )
    return null;
  const items: OrderProposal["items"] = [];
  for (const raw of value.items) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw))
      return null;
    const line = raw as Record<string, unknown>;
    if (
      typeof line.product_query !== "string" ||
      typeof line.quantity !== "number" ||
      !Number.isFinite(line.quantity) ||
      line.quantity <= 0 ||
      line.quantity > 100_000
    )
      return null;
    items.push({
      product_query: line.product_query.trim().slice(0, 120),
      quantity: Math.round(line.quantity * 1000) / 1000,
    });
  }
  if (items.some((item) => !item.product_query)) return null;
  return {
    customer_query: value.customer_query.trim().slice(0, 120),
    items,
    note: value.note.trim().slice(0, 1000),
  };
}
