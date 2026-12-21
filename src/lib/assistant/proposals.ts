import type { PriceOperation } from "@/lib/assistant/price";
import type { ProductCategory } from "@/lib/types";

const PRICE_OPERATIONS: PriceOperation[] = [
  "increase_amount",
  "decrease_amount",
  "increase_percent",
  "decrease_percent",
  "set_price",
  "source_plus_amount",
  "source_minus_amount",
];

const COUNT_WORDS: Record<string, number> = {
  một: 1,
  mot: 1,
  hai: 2,
  ba: 3,
  bốn: 4,
  bon: 4,
  năm: 5,
  nam: 5,
  sáu: 6,
  sau: 6,
  bảy: 7,
  bay: 7,
  tám: 8,
  tam: 8,
  chín: 9,
  chin: 9,
  mười: 10,
  muoi: 10,
};

export function inferCountedProductQuery(text: string) {
  const match = text.match(
    /(?:^|\s)(\d{1,3}|một|mot|hai|ba|bốn|bon|năm|nam|sáu|sau|bảy|bay|tám|tam|chín|chin|mười|muoi)\s+(?:loại|loai)\s+(.+)$/i,
  );
  if (!match) return null;

  const countToken = match[1].toLocaleLowerCase("vi");
  const count = /^\d+$/.test(countToken)
    ? Number(countToken)
    : COUNT_WORDS[countToken];
  const query = match[2]
    .split(
      /\s+(?:lên|xuống|thêm|bớt|tăng|giảm|cộng|thành|giá)(?:\s+(?:thêm|lên|xuống|bớt|giá))*\s+(?=\d|một|mot|hai|ba|bốn|bon|năm|nam|sáu|sau|bảy|bay|tám|tam|chín|chin|mười|muoi)/i,
    )[0]
    .replace(/[.,!?;]+$/g, "")
    .trim();

  return count && count > 0 && count <= 100 && query
    ? { count, query }
    : null;
}

export function inferProductFamilyQuery(text: string) {
  const match = text.match(
    /(?:^|\s)(?:(?:tất cả|toàn bộ|mọi)\s+)?(?:(?:các|những)\s+)?(?:loại|mẫu|dòng|phiên bản)\s+(.+)$/i,
  );
  if (!match) return null;
  const query = match[1]
    .split(
      /\s+(?:lên|xuống|thêm|bớt|tăng|giảm|cộng|thành|giá)(?:\s+(?:thêm|lên|xuống|bớt|giá))*\s+(?=\d|một|mot|hai|ba|bốn|bon|năm|nam|sáu|sau|bảy|bay|tám|tam|chín|chin|mười|muoi)/i,
    )[0]
    .replace(/[.,!?;]+$/g, "")
    .trim();
  return query ? { query } : null;
}

export function isExplicitAllPriceListsRequest(text: string) {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi")
    .replace(/\s+/g, " ");
  return /(?:tat ca|toan bo|moi)(?: cac| nhung)? bang gia\b/.test(
    normalized,
  );
}

export function inferPriceOperationFromText(text: string): PriceOperation | null {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi")
    .replace(/[^a-z0-9%+=-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const hasPercent = normalized.includes("%") || /phan tram/.test(normalized);
  const isDecrease = /\b(giam|ha|bot|tru|re hon|thap hon|it hon|duoi|xuong)\b/.test(
    normalized,
  ) || /-\s*\d/.test(normalized);
  const isIncrease = /\b(tang|nang|them|cong|cao hon|nhieu hon|lon hon|tren|len)\b/.test(
    normalized,
  ) || /\+\s*\d/.test(normalized);
  const hasSourceComparison =
    /\bso voi\b/.test(normalized) ||
    /\b(?:cao hon|nhieu hon|lon hon|thap hon|re hon|it hon)\s+(?:gia|bang gia)\b/.test(
      normalized,
    ) ||
    /\bgia bang\b/.test(normalized) ||
    /\s=\s/.test(normalized);

  if (hasSourceComparison && isDecrease) return "source_minus_amount";
  if (hasSourceComparison && isIncrease) return "source_plus_amount";
  if (
    /\b(?:dat(?: thanh)? gia|dua ve|dong gia|gia moi la|gia se la)\b/.test(
      normalized,
    ) ||
    /\b(?:giam|ha gia).*(?:xuong|con)\s+(?:\d|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi)/.test(
      normalized,
    )
  )
    return "set_price";
  if (hasPercent && isDecrease) return "decrease_percent";
  if (hasPercent && isIncrease) return "increase_percent";
  if (isDecrease) return "decrease_amount";
  if (isIncrease) return "increase_amount";
  return null;
}

export function splitExplicitProductQueries(query: string) {
  const original = query.trim();
  if (!original) return [""];
  const parts = original
    .split(/\s*(?:,|;|\s+(?:và|với|and)\s+)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 1 && parts.length <= 20
    ? [...new Set(parts)]
    : [original];
}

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
