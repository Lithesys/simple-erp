import type { Product, PriceList } from "@/lib/types";

export type AssistantActionKind =
  "price_update" | "order_draft" | "order_delete" | "product_update";
export type AssistantActionStatus =
  "pending" | "applied" | "handed_off" | "cancelled";

export type AssistantAction = {
  id: string;
  kind: AssistantActionKind;
  status: AssistantActionStatus;
  payload: Record<string, unknown>;
  result: Record<string, unknown>;
  created_at: string;
};

export type AssistantMessage = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  metadata: {
    action?: AssistantAction;
    actionId?: string;
    actionStatus?: AssistantActionStatus;
  };
  request_id: string | null;
  created_at: string;
};

export type AssistantConversationSummary = {
  id: string;
  title: string;
  updated_at: string;
};

export type AssistantProduct = Product;
export type AssistantPriceList = PriceList;
