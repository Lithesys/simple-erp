import { NextResponse, type NextRequest } from "next/server";
import { getAssistantSession } from "@/lib/assistant/server";
import { ASSISTANT_CONVERSATION_LIST_MAX_ROWS } from "@/lib/assistant/limits";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getAssistantSession(request);
  if ("response" in session) return session.response;
  const { data, error } = await session.client
    .from("assistant_conversations")
    .select("id,title,updated_at")
    .eq("owner_id", session.user.id)
    .order("updated_at", { ascending: false })
    .limit(ASSISTANT_CONVERSATION_LIST_MAX_ROWS);
  if (error) {
    return NextResponse.json(
      { error: "Không tải được lịch sử trò chuyện." },
      { status: 500 },
    );
  }
  return NextResponse.json({ conversations: data ?? [] });
}
