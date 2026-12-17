import { describe, expect, it } from "vitest";
import { scopeAssistantConversationContext } from "./context";

describe("assistant conversation context scope", () => {
  it("keeps context belonging to the selected conversation", () => {
    expect(
      scopeAssistantConversationContext(
        {
          version: 1,
          conversationId: "conversation-a",
          lastIntent: "order_draft",
        },
        "conversation-a",
      ),
    ).toEqual({
      version: 1,
      conversationId: "conversation-a",
      lastIntent: "order_draft",
    });
  });

  it("discards context tagged for a different conversation", () => {
    expect(
      scopeAssistantConversationContext(
        {
          version: 1,
          conversationId: "conversation-a",
          lastIntent: "order_draft",
          lastActionId: "action-a",
        },
        "conversation-b",
      ),
    ).toEqual({ version: 1, conversationId: "conversation-b" });
  });

  it("binds legacy conversation context to the row it came from", () => {
    expect(
      scopeAssistantConversationContext(
        { version: 1, lastIntent: "inventory_lookup" },
        "conversation-a",
      ),
    ).toEqual({
      version: 1,
      conversationId: "conversation-a",
      lastIntent: "inventory_lookup",
    });
  });
});
