import { NextResponse, type NextRequest } from "next/server";
import { getAssistantProviderStatus } from "@/lib/assistant/groq";
import { getAssistantSession } from "@/lib/assistant/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await getAssistantSession(request);
  if ("response" in session) return session.response;
  const status = await getAssistantProviderStatus();
  return NextResponse.json({
    configured: status.configured,
    supported: status.supported,
    mode: status.mode,
  });
}
