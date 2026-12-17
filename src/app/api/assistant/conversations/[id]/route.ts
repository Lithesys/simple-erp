import { NextResponse, type NextRequest } from "next/server";
import { getAssistantSession, isUuid } from "@/lib/assistant/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAssistantSession(request);
  if ("response" in session) return session.response;
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Hội thoại không hợp lệ." }, { status: 400 });

  const { data: conversation, error: conversationError } = await session.client
    .from("assistant_conversations")
    .select("id,title,context,updated_at")
    .eq("id", id)
    .eq("owner_id", session.user.id)
    .maybeSingle();
  if (conversationError) {
    return NextResponse.json({ error: "Không tải được hội thoại." }, { status: 500 });
  }
  if (!conversation) return NextResponse.json({ error: "Không tìm thấy hội thoại." }, { status: 404 });

  const [messagesResult, actionsResult] = await Promise.all([
    session.client
      .from("assistant_messages")
      .select("id,conversation_id,role,content,metadata,request_id,created_at")
      .eq("conversation_id", id)
      .eq("owner_id", session.user.id)
      .order("created_at", { ascending: true })
      .limit(500),
    session.client
      .from("assistant_actions")
      .select("id,kind,status,payload,result,created_at,request_id")
      .eq("conversation_id", id)
      .eq("owner_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (messagesResult.error || actionsResult.error) {
    return NextResponse.json({ error: "Không tải được nội dung hội thoại." }, { status: 500 });
  }
  return NextResponse.json({
    conversation,
    messages: messagesResult.data ?? [],
    actions: actionsResult.data ?? [],
  });
}
