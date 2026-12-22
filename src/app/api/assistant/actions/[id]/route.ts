import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ASSISTANT_ACTION_MAX_PRICE_CHANGES,
  ASSISTANT_ACTION_REQUEST_MAX_BYTES,
} from "@/lib/assistant/limits";
import {
  calculateAssistantPrice,
  type PriceOperation,
} from "@/lib/assistant/price";
import { scopeAssistantConversationContext } from "@/lib/assistant/context";
import {
  getAssistantSession,
  hasPermission,
  isUuid,
  sameOriginMutationGuard,
} from "@/lib/assistant/server";

export const dynamic = "force-dynamic";

const PRICE_OPERATIONS: PriceOperation[] = [
  "increase_amount",
  "decrease_amount",
  "increase_percent",
  "decrease_percent",
  "set_price",
  "source_plus_amount",
  "source_minus_amount",
];

type PriceChange = {
  product_id: string;
  price_list_id: string;
  expected_price: number | null;
  expected_source_price?: number | null;
};

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const originGuard = sameOriginMutationGuard(request);
  if (originGuard) return originGuard;
  const session = await getAssistantSession(request);
  if ("response" in session) return session.response;
  const { id } = await context.params;
  if (!isUuid(id))
    return NextResponse.json(
      { error: "Đề xuất không hợp lệ." },
      { status: 400 },
    );
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > ASSISTANT_ACTION_REQUEST_MAX_BYTES)
    return NextResponse.json({ error: "Yêu cầu quá dài." }, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Yêu cầu không hợp lệ." },
      { status: 400 },
    );
  }

  const { data: action, error: actionError } = await session.client
    .from("assistant_actions")
    .select("id,conversation_id,kind,status,payload,result,created_at")
    .eq("id", id)
    .eq("owner_id", session.user.id)
    .maybeSingle();
  if (actionError)
    return NextResponse.json(
      { error: "Không tải được đề xuất." },
      { status: 500 },
    );
  if (!action)
    return NextResponse.json(
      { error: "Không tìm thấy đề xuất." },
      { status: 404 },
    );

  if (body.operation === "apply-price") {
    if (action.kind !== "price_update")
      return NextResponse.json(
        { error: "Đề xuất không phải cập nhật giá." },
        { status: 400 },
      );
    if (!(await hasPermission(session.client, "products.update"))) {
      return NextResponse.json(
        { error: "Không có quyền cập nhật giá bán." },
        { status: 403 },
      );
    }
    const operation = body.priceOperation;
    const value = body.value;
    const sourcePriceListId = body.sourcePriceListId;
    if (
      !PRICE_OPERATIONS.includes(operation as PriceOperation) ||
      typeof value !== "number" ||
      !Number.isFinite(value)
    ) {
      return NextResponse.json(
        { error: "Chức năng hoặc mức giá không hợp lệ." },
        { status: 400 },
      );
    }
    if (
      !Array.isArray(body.changes) ||
      body.changes.length < 1 ||
      body.changes.length > ASSISTANT_ACTION_MAX_PRICE_CHANGES
    ) {
      return NextResponse.json(
        {
          error: `Chọn từ 1 đến ${ASSISTANT_ACTION_MAX_PRICE_CHANGES} mức giá để cập nhật.`,
        },
        { status: 400 },
      );
    }
    if (
      ((operation === "source_plus_amount" ||
        operation === "source_minus_amount") &&
        !isUuid(sourcePriceListId)) ||
      (operation !== "source_plus_amount" &&
        operation !== "source_minus_amount" &&
        sourcePriceListId !== null &&
        sourcePriceListId !== undefined)
    )
      return NextResponse.json(
        { error: "Bảng giá nguồn không hợp lệ." },
        { status: 400 },
      );
    const actionPayload = action.payload as Record<string, unknown>;
    const proposalPriceLists = Array.isArray(actionPayload.price_lists)
      ? (actionPayload.price_lists as Array<{ id?: unknown }>)
      : [];
    if (
      typeof sourcePriceListId === "string" &&
      !proposalPriceLists.some(
        (priceList) => priceList.id === sourcePriceListId,
      )
    ) {
      return NextResponse.json(
        { error: "Bảng giá nguồn không thuộc đề xuất này." },
        { status: 400 },
      );
    }
    const changes: PriceChange[] = [];
    const uniquePairs = new Set<string>();
    for (const candidate of body.changes) {
      if (
        typeof candidate !== "object" ||
        candidate === null ||
        Array.isArray(candidate)
      ) {
        return NextResponse.json(
          { error: "Danh sách giá không hợp lệ." },
          { status: 400 },
        );
      }
      const entry = candidate as Record<string, unknown>;
      if (
        !isUuid(entry.product_id) ||
        !isUuid(entry.price_list_id) ||
        !(
          entry.expected_price === null ||
          (typeof entry.expected_price === "number" &&
            Number.isFinite(entry.expected_price) &&
            entry.expected_price >= 0)
        ) ||
        !(
          entry.expected_source_price === undefined ||
          entry.expected_source_price === null ||
          (typeof entry.expected_source_price === "number" &&
            Number.isFinite(entry.expected_source_price) &&
            entry.expected_source_price >= 0)
        )
      )
        return NextResponse.json(
          { error: "Giá trước khi cập nhật không hợp lệ." },
          { status: 400 },
        );
      const pair = `${entry.product_id}:${entry.price_list_id}`;
      if (uniquePairs.has(pair))
        return NextResponse.json(
          { error: "Danh sách có giá bị lặp." },
          { status: 400 },
        );
      uniquePairs.add(pair);
      if (
        (operation === "source_plus_amount" ||
          operation === "source_minus_amount") &&
        typeof entry.expected_source_price !== "number"
      ) {
        return NextResponse.json(
          { error: "Thiếu giá nguồn trong bản xem trước." },
          { status: 400 },
        );
      }
      if (
        operation !== "source_plus_amount" &&
        operation !== "source_minus_amount" &&
        entry.expected_source_price !== undefined &&
        entry.expected_source_price !== null
      ) {
        return NextResponse.json(
          { error: "Giá nguồn không được dùng cho chức năng này." },
          { status: 400 },
        );
      }
      if (
        entry.expected_price === null &&
        operation !== "set_price" &&
        operation !== "source_plus_amount" &&
        operation !== "source_minus_amount"
      ) {
        return NextResponse.json(
          {
            error:
              "Không thể cộng hoặc giảm khi giá hiện tại chưa được thiết lập.",
          },
          { status: 400 },
        );
      }
      try {
        calculateAssistantPrice(
          operation === "source_plus_amount" ||
            operation === "source_minus_amount"
            ? (entry.expected_source_price as number)
            : entry.expected_price,
          operation as PriceOperation,
          value,
        );
      } catch (error) {
        return NextResponse.json(
          {
            error:
              error instanceof Error ? error.message : "Giá mới không hợp lệ.",
          },
          { status: 400 },
        );
      }
      changes.push({
        product_id: entry.product_id,
        price_list_id: entry.price_list_id,
        expected_price: entry.expected_price,
        ...(typeof entry.expected_source_price === "number"
          ? { expected_source_price: entry.expected_source_price }
          : {}),
      });
    }
    const { data, error } = await session.client.rpc(
      "apply_assistant_price_update_v2",
      {
        p_action_id: id,
        p_operation: operation,
        p_value: value,
        p_source_price_list_id: sourcePriceListId ?? null,
        p_changes: changes,
      },
    );
    if (error) {
      const conflict =
        error.message.includes("đã thay đổi") ||
        error.message.includes("không còn ở trạng thái chờ");
      return NextResponse.json(
        {
          error: conflict
            ? "Giá hoặc trạng thái đề xuất đã thay đổi. Tải lại cuộc hội thoại rồi thử lại."
            : "Không áp dụng được mức giá này. Kiểm tra quyền và dữ liệu rồi thử lại.",
        },
        { status: conflict ? 409 : error.code === "42501" ? 403 : 400 },
      );
    }
    const { data: updatedAction } = await session.client
      .from("assistant_actions")
      .select("id,kind,status,payload,result,created_at")
      .eq("id", id)
      .eq("owner_id", session.user.id)
      .maybeSingle();
    await updateConversationContext(
      session.client,
      session.user.id,
      action.conversation_id,
      id,
      "applied",
    );
    return NextResponse.json({ result: data, action: updatedAction });
  }

  if (body.operation === "handed-off" || body.operation === "cancel") {
    const status = body.operation === "handed-off" ? "handed_off" : "cancelled";
    if (status === "handed_off" && action.kind !== "order_draft") {
      return NextResponse.json(
        { error: "Chỉ đơn nháp mới có thể mở trong POS." },
        { status: 400 },
      );
    }
    if (
      status === "handed_off" &&
      !(await hasPermission(session.client, "sales.create"))
    ) {
      return NextResponse.json(
        { error: "Không có quyền tạo đơn bán." },
        { status: 403 },
      );
    }
    const { error } = await session.client.rpc("set_assistant_action_status", {
      p_action_id: id,
      p_status: status,
    });
    if (error) {
      return NextResponse.json(
        { error: "Đề xuất đã được xử lý hoặc không còn khả dụng." },
        { status: 409 },
      );
    }
    const { data: updatedAction } = await session.client
      .from("assistant_actions")
      .select("id,kind,status,payload,result,created_at")
      .eq("id", id)
      .eq("owner_id", session.user.id)
      .maybeSingle();
    await updateConversationContext(
      session.client,
      session.user.id,
      action.conversation_id,
      id,
      status,
    );
    return NextResponse.json({ action: updatedAction });
  }

  const confirmedActionOperation =
    body.operation === "cancel-order"
      ? {
          kind: "order_delete",
          permission: "orders.delete",
          rpc: "apply_assistant_order_cancellation",
          error: "Không hủy được đơn hàng. Kiểm tra quyền và trạng thái đơn.",
        }
      : body.operation === "apply-product-update"
        ? {
            kind: "product_update",
            permission: "products.update",
            rpc: "apply_assistant_product_update",
            error: "Không cập nhật được hàng hóa. Kiểm tra quyền và dữ liệu.",
          }
        : null;
  if (confirmedActionOperation) {
    if (action.kind !== confirmedActionOperation.kind) {
      return NextResponse.json(
        { error: "Đề xuất không khớp với thao tác xác nhận." },
        { status: 400 },
      );
    }
    if (
      !(await hasPermission(
        session.client,
        confirmedActionOperation.permission,
      ))
    ) {
      return NextResponse.json(
        { error: "Tài khoản của bạn chưa được cấp quyền cho thao tác này." },
        { status: 403 },
      );
    }
    const { data, error } = await session.client.rpc(
      confirmedActionOperation.rpc,
      { p_action_id: id },
    );
    if (error) {
      const conflict =
        error.message.includes("đã thay đổi") ||
        error.message.includes("không còn ở trạng thái chờ") ||
        error.message.includes("đã được xử lý");
      return NextResponse.json(
        {
          error: conflict
            ? "Dữ liệu đã thay đổi hoặc đề xuất đã được xử lý. Tải lại hội thoại rồi thử lại."
            : confirmedActionOperation.error,
        },
        { status: conflict ? 409 : error.code === "42501" ? 403 : 400 },
      );
    }
    const { data: updatedAction } = await session.client
      .from("assistant_actions")
      .select("id,kind,status,payload,result,created_at")
      .eq("id", id)
      .eq("owner_id", session.user.id)
      .maybeSingle();
    await updateConversationContext(
      session.client,
      session.user.id,
      action.conversation_id,
      id,
      "applied",
    );
    return NextResponse.json({ result: data, action: updatedAction });
  }

  return NextResponse.json(
    { error: "Thao tác không hợp lệ." },
    { status: 400 },
  );
}

async function updateConversationContext(
  client: SupabaseClient,
  ownerId: string,
  conversationId: string,
  actionId: string,
  status: string,
) {
  const { data } = await client
    .from("assistant_conversations")
    .select("context")
    .eq("id", conversationId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  const context = scopeAssistantConversationContext(
    data?.context,
    conversationId,
  );
  await client
    .from("assistant_conversations")
    .update({
      context: { ...context, lastActionId: actionId, lastActionStatus: status },
    })
    .eq("id", conversationId)
    .eq("owner_id", ownerId);
}
