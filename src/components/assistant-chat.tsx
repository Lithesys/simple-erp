"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Check,
  Clock3,
  Menu,
  MessageSquareText,
  Plus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { AppButton } from "@/components/app-button";
import { AppInput } from "@/components/app-input";
import { ModalLayer } from "@/components/modal-layer";
import {
  usePosOrderTabs,
  type PosOrderValues,
} from "@/components/pos-order-tabs-context";
import { useStoreBrand } from "@/components/store-brand-provider";
import { getMobileHref } from "@/lib/mobile-routes";
import type { Product } from "@/lib/types";
import type {
  AssistantAction,
  AssistantActionStatus,
  AssistantConversationSummary,
  AssistantMessage,
} from "@/lib/assistant/types";
import {
  AssistantConfirmMutationDialog,
  AssistantOrderDraftDialog,
  AssistantPriceUpdateDialog,
} from "@/components/assistant-action-dialogs";

type ProviderStatus = { configured: boolean; supported: boolean; mode: string };
type ActionRecord = AssistantAction & { request_id?: string };
type ChatReply = {
  conversationId: string;
  message: AssistantMessage;
  action: ActionRecord | null;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const result = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(result.error || "Không thực hiện được yêu cầu.");
  return result;
}

const PROMPTS = [
  { label: "Cập nhật giá theo danh mục", text: "Điều chỉnh giá của danh mục " },
  { label: "Cộng vào giá hiện tại", text: "Thêm 500 đồng vào giá " },
  {
    label: "Tra cứu tồn và biến động",
    text: "Tra cứu tồn kho và biến động của ",
  },
  { label: "Tạo đơn bán nháp", text: "Tạo đơn bán nháp gồm " },
  { label: "Hỏi cách sử dụng ERP", text: "Hướng dẫn tôi cách " },
];

function getActionId(message: AssistantMessage) {
  const value = message.metadata?.actionId;
  return typeof value === "string" ? value : null;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function actionStatusText(
  status: AssistantActionStatus,
  kind?: AssistantAction["kind"],
) {
  switch (status) {
    case "applied":
      return kind === "order_delete"
        ? "Đã hủy đơn hàng"
        : kind === "product_update"
          ? "Đã cập nhật hàng hóa"
          : "Đã cập nhật giá";
    case "handed_off":
      return "Đã mở đơn nháp trong POS";
    case "cancelled":
      return "Đã hủy đề xuất";
    default:
      return "Đang chờ xác nhận";
  }
}

export function AssistantChat({ userName }: { userName: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { displayName } = useStoreBrand();
  const { createOrder } = usePosOrderTabs();
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<
    AssistantConversationSummary[]
  >([]);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [actions, setActions] = useState<Record<string, ActionRecord>>({});
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [dialogAction, setDialogAction] = useState<ActionRecord | null>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const focusReturnRef = useRef<HTMLElement | null>(null);
  const retryRef = useRef<{
    text: string;
    requestId: string;
    conversationId: string | null;
  } | null>(null);

  const actionMap = useMemo(() => actions, [actions]);

  const loadConversationList = useCallback(async () => {
    const result = await requestJson<{
      conversations: AssistantConversationSummary[];
    }>("/api/assistant/conversations");
    setConversations(result.conversations);
  }, []);

  const openChat = useCallback(() => {
    focusReturnRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : launcherRef.current;
    setOpen(true);
    setError("");
  }, []);

  const closeChat = useCallback(() => {
    setOpen(false);
    setHistoryOpen(false);
    setDialogAction(null);
  }, []);

  useEffect(() => {
    if (!open) {
      focusReturnRef.current?.focus({ preventScroll: true });
      return;
    }
    let cancelled = false;
    const shell = document.querySelector<HTMLElement>(".app-shell");
    const previousInert = shell?.inert ?? false;
    if (shell) shell.inert = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => closeRef.current?.focus(), 0);
    void requestJson<ProviderStatus>("/api/assistant/config")
      .then((status) => {
        if (!cancelled) setProvider(status);
      })
      .catch((loadError) => {
        if (!cancelled)
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Không tải được cấu hình trợ lý.",
          );
      });
    void requestJson<{ conversations: AssistantConversationSummary[] }>(
      "/api/assistant/conversations",
    )
      .then((list) => {
        if (!cancelled) setConversations(list.conversations);
      })
      .catch((loadError) => {
        if (!cancelled)
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Không tải được lịch sử trò chuyện.",
          );
      });
    return () => {
      cancelled = true;
      if (shell) shell.inert = previousInert;
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, open]);

  const startNewConversation = useCallback(() => {
    if (busy || loadingConversation) return;
    setConversationId(null);
    setMessages([]);
    setActions({});
    setInput("");
    setError("");
    setHistoryOpen(false);
    retryRef.current = null;
    window.setTimeout(() => composerRef.current?.focus(), 0);
  }, [busy, loadingConversation]);

  const openConversation = useCallback(
    async (id: string) => {
      if (busy || loadingConversation) return;
      setLoadingConversation(true);
      setError("");
      setConversationId(null);
      setMessages([]);
      setActions({});
      setInput("");
      retryRef.current = null;
      try {
        const result = await requestJson<{
          conversation: AssistantConversationSummary;
          messages: AssistantMessage[];
          actions: ActionRecord[];
        }>(`/api/assistant/conversations/${id}`);
        setConversationId(result.conversation.id);
        setMessages(result.messages);
        setActions(
          Object.fromEntries(
            result.actions.map((action) => [action.id, action]),
          ),
        );
        setHistoryOpen(false);
        retryRef.current = null;
        window.setTimeout(() => composerRef.current?.focus(), 0);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Không tải được hội thoại.",
        );
      } finally {
        setLoadingConversation(false);
      }
    },
    [busy, loadingConversation],
  );

  const sendMessage = useCallback(
    async (rawText?: string) => {
      const text = (rawText ?? input).trim();
      if (
        !text ||
        busy ||
        loadingConversation ||
        !provider?.supported ||
        !provider.configured
      )
        return;
      const savedRetry = retryRef.current;
      const requestId =
        savedRetry?.text === text ? savedRetry.requestId : crypto.randomUUID();
      const targetConversationId =
        savedRetry?.text === text ? savedRetry.conversationId : conversationId;
      const tempId = `pending-${requestId}`;
      const optimisticMessage: AssistantMessage = {
        id: tempId,
        conversation_id: targetConversationId || "pending",
        role: "user",
        content: text,
        metadata: {},
        request_id: requestId,
        created_at: new Date().toISOString(),
      };
      setMessages((current) => [...current, optimisticMessage]);
      setInput("");
      setBusy(true);
      setError("");
      retryRef.current = {
        text,
        requestId,
        conversationId: targetConversationId,
      };
      try {
        const result = await requestJson<ChatReply>("/api/assistant/chat", {
          method: "POST",
          body: JSON.stringify({
            text,
            requestId,
            conversationId: targetConversationId,
          }),
        });
        retryRef.current = null;
        setConversationId(result.conversationId);
        setMessages((current) => [
          ...current.filter((message) => message.id !== tempId),
          { ...optimisticMessage, conversation_id: result.conversationId },
          result.message,
        ]);
        if (result.action)
          setActions((current) => ({
            ...current,
            [result.action!.id]: result.action!,
          }));
        void loadConversationList().catch(() => undefined);
      } catch (sendError) {
        setMessages((current) =>
          current.filter((message) => message.id !== tempId),
        );
        setInput(text);
        setError(
          sendError instanceof Error
            ? sendError.message
            : "Không gửi được tin nhắn.",
        );
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      conversationId,
      input,
      loadConversationList,
      loadingConversation,
      provider,
    ],
  );

  const changeActionStatus = useCallback(
    async (actionId: string, operation: "handed-off" | "cancel") => {
      const result = await requestJson<{ action: ActionRecord }>(
        `/api/assistant/actions/${actionId}`,
        {
          method: "POST",
          body: JSON.stringify({ operation }),
        },
      );
      setActions((current) => ({ ...current, [actionId]: result.action }));
      void loadConversationList().catch(() => undefined);
      return result.action;
    },
    [loadConversationList],
  );

  const applyPriceAction = useCallback(
    async (
      actionId: string,
      priceOperation: string,
      value: number,
      sourcePriceListId: string | null,
      changes: Array<{
        product_id: string;
        price_list_id: string;
        expected_price: number | null;
        expected_source_price?: number | null;
      }>,
    ) => {
      const result = await requestJson<{ action: ActionRecord }>(
        `/api/assistant/actions/${actionId}`,
        {
          method: "POST",
          body: JSON.stringify({
            operation: "apply-price",
            priceOperation,
            value,
            sourcePriceListId,
            changes,
          }),
        },
      );
      setActions((current) => ({ ...current, [actionId]: result.action }));
      void loadConversationList().catch(() => undefined);
      return result.action;
    },
    [loadConversationList],
  );

  const confirmAssistantMutation = useCallback(
    async (
      actionId: string,
      operation: "cancel-order" | "apply-product-update",
    ) => {
      const result = await requestJson<{ action: ActionRecord }>(
        `/api/assistant/actions/${actionId}`,
        {
          method: "POST",
          body: JSON.stringify({ operation }),
        },
      );
      setActions((current) => ({ ...current, [actionId]: result.action }));
      void loadConversationList().catch(() => undefined);
      return result.action;
    },
    [loadConversationList],
  );

  const fillOrderDraft = useCallback(
    async (action: ActionRecord, values: PosOrderValues) => {
      const orderId = createOrder(values, action.id);
      if (!orderId)
        throw new Error("Đơn nháp chưa sẵn sàng. Thử lại sau ít giây.");
      const updatedAction = await changeActionStatus(action.id, "handed-off");
      setDialogAction(null);
      closeChat();
      router.push(
        pathname.startsWith("/mobile/") ? getMobileHref("/pos") : "/pos",
      );
      return updatedAction;
    },
    [changeActionStatus, closeChat, createOrder, pathname, router],
  );

  const cancelAction = useCallback(
    async (actionId: string) => {
      try {
        await changeActionStatus(actionId, "cancel");
      } catch (cancelError) {
        setError(
          cancelError instanceof Error
            ? cancelError.message
            : "Không hủy được đề xuất.",
        );
      }
    },
    [changeActionStatus],
  );

  function handlePanelKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!panelRef.current?.contains(event.target as Node)) return;
    if (event.key !== "Tab" || !panelRef.current) return;
    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => !element.closest("[hidden]"));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function actionCard(actionId: string) {
    const action = actionMap[actionId];
    if (!action) return null;
    const payload = action.payload as Record<string, unknown>;
    return (
      <section
        className="assistant-action-card"
        aria-label={
          action.kind === "price_update"
            ? "Đề xuất cập nhật giá"
            : action.kind === "order_draft"
              ? "Đề xuất đơn nháp"
              : action.kind === "order_delete"
                ? "Đề xuất hủy đơn hàng"
                : "Đề xuất cập nhật hàng hóa"
        }
      >
        <div className="assistant-action-card-heading">
          <span className="assistant-action-icon">
            <Sparkles size={16} />
          </span>
          <div>
            <strong>
              {action.kind === "price_update"
                ? "Đề xuất cập nhật giá bán"
                : action.kind === "order_draft"
                  ? "Đề xuất đơn hàng nháp"
                  : action.kind === "order_delete"
                    ? "Đề xuất hủy đơn hàng"
                    : "Đề xuất cập nhật hàng hóa"}
            </strong>
            <small>{actionStatusText(action.status, action.kind)}</small>
          </div>
        </div>
        <p>
          {action.kind === "price_update"
            ? `${(payload.products as Product[] | undefined)?.length ?? 0} hàng hóa khớp với yêu cầu. Bạn sẽ chọn bảng giá và kiểm tra thay đổi trước khi áp dụng.`
            : action.kind === "order_draft"
              ? `${(payload.items as unknown[] | undefined)?.length ?? 0} dòng hàng hóa. Đơn chỉ được điền vào tab POS để rà soát.`
              : action.kind === "order_delete"
                ? `Đơn ${String(payload.order_no ?? "")} sẽ được hủy sau khi bạn xác nhận.`
                : `Sẽ cập nhật ${Object.keys((payload.changes ?? {}) as object).length} thuộc tính hàng hóa sau khi bạn xác nhận.`}
        </p>
        <div className="assistant-action-card-actions">
          {action.status === "pending" && (
            <>
              <AppButton
                variant="primary"
                type="button"
                onClick={() => setDialogAction(action)}
              >
                {action.kind === "price_update"
                  ? "Xem và xác nhận"
                  : action.kind === "order_draft"
                    ? "Rà soát đơn nháp"
                    : action.kind === "order_delete"
                      ? "Rà soát và hủy"
                      : "Rà soát thay đổi"}
              </AppButton>
              <AppButton
                variant="ghost"
                type="button"
                onClick={() => void cancelAction(action.id)}
              >
                Hủy
              </AppButton>
            </>
          )}
          {action.status !== "pending" && (
            <span className="assistant-action-status">
              <Check size={15} /> {actionStatusText(action.status, action.kind)}
            </span>
          )}
        </div>
      </section>
    );
  }

  return (
    <>
      <AppButton
        ref={launcherRef}
        variant="ghost"
        type="button"
        className="assistant-launcher"
        aria-label="Mở Trợ lý AI"
        aria-controls="assistant-chat-dialog"
        aria-expanded={open}
        onClick={open ? closeChat : openChat}
      >
        <Sparkles size={17} aria-hidden="true" />
        <span>Trợ lý AI</span>
      </AppButton>

      {open && (
        <ModalLayer
          className="assistant-chat-overlay"
          onEscape={closeChat}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeChat();
          }}
        >
          <div
            ref={panelRef}
            id="assistant-chat-dialog"
            className="assistant-chat-panel"
            role="dialog"
            aria-modal="true"
            aria-label={`Trợ lý AI ${displayName}`}
            onKeyDown={handlePanelKeyDown}
          >
            <header className="assistant-chat-header">
              <div className="assistant-chat-header-start">
                <AppButton
                  variant="ghost"
                  type="button"
                  className="assistant-icon-button"
                  aria-label={
                    historyOpen
                      ? "Đóng lịch sử hội thoại"
                      : "Mở lịch sử hội thoại"
                  }
                  aria-expanded={historyOpen}
                  onClick={() => {
                    setHistoryOpen((current) => !current);
                    void loadConversationList().catch(() => undefined);
                  }}
                >
                  <Menu size={19} />
                </AppButton>
                <div className="assistant-brand-mark" aria-hidden="true">
                  <Sparkles size={20} />
                </div>
                <div className="assistant-chat-title">
                  <strong>Trợ lý AI</strong>
                  <small>
                    {provider?.supported && provider.configured
                      ? "Sẵn sàng hỗ trợ"
                      : "Cần cấu hình trước khi dùng"}
                  </small>
                </div>
              </div>
              <div className="assistant-chat-header-actions">
                <AppButton
                  variant="ghost"
                  type="button"
                  className="assistant-icon-button"
                  disabled={busy || loadingConversation}
                  aria-label="Bắt đầu hội thoại mới"
                  onClick={startNewConversation}
                >
                  <Plus size={19} />
                </AppButton>
                <AppButton
                  ref={closeRef}
                  variant="ghost"
                  type="button"
                  className="assistant-icon-button"
                  aria-label="Đóng Trợ lý AI"
                  onClick={closeChat}
                >
                  <X size={19} />
                </AppButton>
              </div>
            </header>

            {historyOpen && (
              <aside
                ref={historyRef}
                className="assistant-history"
                aria-label="Lịch sử hội thoại"
              >
                <div className="assistant-history-heading">
                  <div>
                    <Clock3 size={16} />
                    <strong>Lịch sử hội thoại</strong>
                  </div>
                  <AppButton
                    variant="ghost"
                    type="button"
                    className="assistant-history-close"
                    aria-label="Đóng lịch sử"
                    onClick={() => setHistoryOpen(false)}
                  >
                    <X size={16} />
                  </AppButton>
                </div>
                <AppButton
                  variant="secondary"
                  type="button"
                  className="assistant-new-chat"
                  iconLeft={<Plus size={16} />}
                  disabled={busy || loadingConversation}
                  onClick={startNewConversation}
                >
                  Cuộc trò chuyện mới
                </AppButton>
                <div
                  className="assistant-history-list"
                  aria-busy={loadingConversation}
                >
                  {conversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      className={`assistant-history-item${conversation.id === conversationId ? " is-current" : ""}`}
                      disabled={busy || loadingConversation}
                      onClick={() => void openConversation(conversation.id)}
                    >
                      <MessageSquareText size={16} aria-hidden="true" />
                      <span>
                        <strong>
                          {conversation.title || "Cuộc hội thoại mới"}
                        </strong>
                        <small>{formatDate(conversation.updated_at)}</small>
                      </span>
                    </button>
                  ))}
                  {!conversations.length && (
                    <p className="assistant-history-empty">
                      Chưa có hội thoại đã lưu.
                    </p>
                  )}
                </div>
              </aside>
            )}

            <main
              className="assistant-chat-content"
              aria-label="Nội dung trò chuyện"
              aria-busy={busy || loadingConversation}
            >
              <div
                className="assistant-message-list"
                aria-live="polite"
                aria-relevant="additions text"
              >
                {!messages.length && (
                  <div className="assistant-welcome">
                    <div className="assistant-welcome-emoji" aria-hidden="true">
                      <Bot size={38} />
                    </div>
                    <div>
                      <h2>Xin chào, {userName || "bạn"}!</h2>
                      <p>
                        Mình có thể hướng dẫn sử dụng ERP, chuẩn bị cập nhật giá
                        bán và điền đơn nháp để bạn kiểm tra trong POS.
                      </p>
                    </div>
                  </div>
                )}
                {messages.map((message) => {
                  const linkedActionId = getActionId(message);
                  return (
                    <article
                      key={message.id}
                      className={`assistant-message assistant-message--${message.role}`}
                    >
                      {message.role === "assistant" && (
                        <span className="assistant-avatar" aria-hidden="true">
                          <Sparkles size={14} />
                        </span>
                      )}
                      <div className="assistant-message-body">
                        {message.role === "assistant" ? (
                          <div className="assistant-message-markdown">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              rehypePlugins={[rehypeSanitize]}
                            >
                              {message.content}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          <p>{message.content}</p>
                        )}
                        {linkedActionId && actionCard(linkedActionId)}
                      </div>
                    </article>
                  );
                })}
                {busy && (
                  <div className="assistant-thinking" role="status">
                    <span
                      className="assistant-thinking-dots"
                      aria-hidden="true"
                    >
                      <span />
                      <span />
                      <span />
                    </span>
                    Trợ lý đang soạn phản hồi…
                  </div>
                )}
                <div ref={messageEndRef} />
              </div>
            </main>

            {error && (
              <p className="assistant-error" role="alert">
                {error}
              </p>
            )}
            {(!provider || !provider.supported || !provider.configured) && (
              <p className="assistant-config-note" role="status">
                {provider && !provider.supported
                  ? "Trợ lý Windows hiện yêu cầu kết nối Supabase dùng chung."
                  : provider && !provider.configured
                    ? provider.mode === "web"
                      ? "Quản trị viên cần cấu hình GROQ_API_KEY trên máy chủ web."
                      : "Chưa có Groq API key. Quản trị viên có thể cấu hình trong Cài đặt hệ thống."
                    : "Đang kiểm tra cấu hình trợ lý…"}
              </p>
            )}

            {messages.length === 0 && (
              <div className="assistant-prompts" aria-label="Gợi ý câu hỏi">
                {PROMPTS.map((prompt) => (
                  <button
                    key={prompt.label}
                    type="button"
                    onClick={() => {
                      setInput(prompt.text);
                      window.setTimeout(() => composerRef.current?.focus(), 0);
                    }}
                  >
                    {prompt.label}
                  </button>
                ))}
              </div>
            )}
            <form
              className="assistant-composer"
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage();
              }}
            >
              <span className="assistant-composer-mark" aria-hidden="true">
                <Plus size={20} />
              </span>
              <AppInput
                ref={composerRef}
                value={input}
                disabled={
                  busy ||
                  loadingConversation ||
                  !provider?.configured ||
                  !provider?.supported
                }
                aria-label="Nhập tin nhắn cho Trợ lý AI"
                placeholder={
                  provider?.configured
                    ? "Hỏi tôi bất cứ điều gì…"
                    : "Cấu hình Groq để bắt đầu trò chuyện…"
                }
                onChange={(event) => setInput(event.target.value)}
              />
              <AppButton
                variant="primary"
                type="submit"
                iconOnly
                className="assistant-send-button"
                aria-label="Gửi tin nhắn"
                disabled={
                  busy ||
                  loadingConversation ||
                  !input.trim() ||
                  !provider?.configured ||
                  !provider?.supported
                }
              >
                <Send size={17} />
              </AppButton>
            </form>
          </div>
        </ModalLayer>
      )}

      {dialogAction?.kind === "price_update" && (
        <AssistantPriceUpdateDialog
          action={dialogAction}
          onClose={() => setDialogAction(null)}
          onApply={applyPriceAction}
        />
      )}
      {dialogAction?.kind === "order_draft" && (
        <AssistantOrderDraftDialog
          action={dialogAction}
          onClose={() => setDialogAction(null)}
          onCreateDraft={fillOrderDraft}
        />
      )}
      {(dialogAction?.kind === "order_delete" ||
        dialogAction?.kind === "product_update") && (
        <AssistantConfirmMutationDialog
          action={dialogAction}
          onClose={() => setDialogAction(null)}
          onConfirm={confirmAssistantMutation}
        />
      )}
    </>
  );
}
