import type { ReactNode } from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AssistantAction } from "@/lib/assistant/types";
import type { PriceList, Product } from "@/lib/types";

vi.mock("@/components/modal-layer", () => ({
  ModalLayer: ({ children }: { children: ReactNode }) => children,
}));

import { AssistantPriceUpdateDialog } from "./assistant-action-dialogs";

const priceLists: PriceList[] = [
  { id: "wholesale", name: "Giá sĩ", is_default: true, is_active: true },
  { id: "common", name: "Giá chung", is_default: false, is_active: true },
  { id: "delivery", name: "Chở đi", is_default: false, is_active: true },
];

function makeProduct(id: string, name: string, basePrice: number): Product {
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

describe("AssistantPriceUpdateDialog", () => {
  it("preselects both matching products and all three price lists", () => {
    const products = [
      makeProduct("nuti-dau", "Nuti Dâu", 171_000),
      makeProduct("nuti-cam", "Nuti Cam", 172_000),
    ];
    const action: AssistantAction = {
      id: "action-1",
      kind: "price_update",
      status: "pending",
      payload: {
        operation: "increase_amount",
        value: 1000,
        product_query: "Nuti",
        all_products: false,
        select_matching_products: true,
        target_price_list_ids: priceLists.map((priceList) => priceList.id),
        products,
        price_lists: priceLists,
      },
      result: {},
      created_at: "2026-12-19T00:00:00.000Z",
    };
    const markup = renderToStaticMarkup(
      createElement(AssistantPriceUpdateDialog, {
        action,
        onClose: () => undefined,
        onApply: async () => undefined,
      }),
    );

    expect(markup).toContain("2 đã chọn · 2 gợi ý");
    expect(markup).toContain("3 đã chọn");
    expect(markup).toContain("6 mức giá");
    expect(markup).toContain("Tên (bảng giá)");
    expect(markup).toContain("Giá ban đầu");
    expect(markup).toContain("Giá cập nhật");
    const body = markup.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0] ?? "";
    expect(body.match(/<tr\b/g)).toHaveLength(6);
    expect(body).toContain("Nuti Dâu");
    expect(body).toContain("Nuti Cam");
  });
});
