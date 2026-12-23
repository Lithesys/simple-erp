import { NextResponse, type NextRequest } from "next/server";
import { createAuthClient } from "@/lib/data/server";
import { recordActivityAuthEvent } from "@/lib/activity-auth";

export async function POST(request: NextRequest) {
  let token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const body = (await request.json().catch(() => ({}))) as {
    refresh_token?: string;
  };
  if (!token || !url || !anonKey)
    return NextResponse.json(
      { error: "Phiên đăng nhập không hợp lệ." },
      { status: 401 },
    );

  const auth = createAuthClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let { data, error } = await auth.auth.getUser(token);
  if ((error || !data.user) && body.refresh_token) {
    const refreshed = await auth.auth.refreshSession({
      refresh_token: body.refresh_token,
    });
    if (!refreshed.error && refreshed.data.user && refreshed.data.session) {
      token = refreshed.data.session.access_token;
      data = { user: refreshed.data.user } as typeof data;
      error = null;
    }
  }
  if (error || !data.user)
    return NextResponse.json(
      { error: "Phiên đăng nhập không hợp lệ." },
      { status: 401 },
    );

  const recorded = await recordActivityAuthEvent({
    userId: data.user.id,
    accessToken: token,
    event: "logout",
    userAgent: request.headers.get("user-agent"),
  });
  try {
    const response = await fetch(
      `${url.replace(/\/$/, "")}/auth/v1/logout?scope=local`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok)
      return NextResponse.json(
        { error: "Không thể thu hồi phiên đăng nhập." },
        { status: 503 },
      );
  } catch {
    return NextResponse.json(
      { error: "Không thể thu hồi phiên đăng nhập." },
      { status: 503 },
    );
  }
  return NextResponse.json({ recorded });
}
