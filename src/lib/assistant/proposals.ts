import type { PriceOperation } from "@/lib/assistant/price";

const PRICE_OPERATIONS: PriceOperation[] = [
  "increase_amount",
  "decrease_amount",
  "increase_percent",
  "decrease_percent",
  "set_price",
];

export type PriceProposal = {
  product_query: string;
  all_products: boolean;
  operation: PriceOperation;
  value: number;
};

export type OrderProposal = {
  customer_query: string;
  items: Array<{ product_query: string; quantity: number }>;
  note: string;
};

export function isExplicitAllProductsRequest(text: string) {
  return /(?:tất cả|toàn bộ|mọi)(?:\s+(?:các|những))?\s+(?:hàng hóa|sản phẩm|mặt hàng)\b/i.test(text);
}

export function normalizePriceProposal(
  value: Record<string, unknown>,
): PriceProposal | null {
  if (
    typeof value.product_query !== "string" ||
    typeof value.all_products !== "boolean" ||
    !PRICE_OPERATIONS.includes(value.operation as PriceOperation) ||
    typeof value.value !== "number" ||
    !Number.isFinite(value.value)
  ) return null;
  return {
    product_query: value.product_query.trim().slice(0, 120),
    all_products: value.all_products,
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
  ) return null;
  const items: OrderProposal["items"] = [];
  for (const raw of value.items) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const line = raw as Record<string, unknown>;
    if (
      typeof line.product_query !== "string" ||
      typeof line.quantity !== "number" ||
      !Number.isFinite(line.quantity) ||
      line.quantity <= 0 ||
      line.quantity > 100_000
    ) return null;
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
