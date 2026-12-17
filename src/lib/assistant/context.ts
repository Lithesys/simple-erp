export function scopeAssistantConversationContext(
  value: unknown,
  conversationId: string,
): Record<string, unknown> {
  const context =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};

  if (
    typeof context.conversationId === "string" &&
    context.conversationId !== conversationId
  ) {
    return { version: 1, conversationId };
  }

  return { ...context, version: 1, conversationId };
}
