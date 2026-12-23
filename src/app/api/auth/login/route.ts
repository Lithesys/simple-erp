import { NextResponse, type NextRequest } from "next/server";
import { createAuthClient, createServiceClient } from "@/lib/data/server";
import { recordActivityAuthEvent } from "@/lib/activity-auth";
import { consumeServerRateLimit } from "@/lib/server-rate-limit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };
    const username = body.username?.trim().toLowerCase() || "";
    const admin = createServiceClient();
    const ip =
      request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      "unknown";
    const limits = await Promise.all([
      consumeServerRateLimit(admin, `login:ip:${ip}`, 30, 15 * 60),
      consumeServerRateLimit(admin, `login:user:${username}`, 8, 15 * 60),
      consumeServerRateLimit(admin, `login:pair:${ip}:${username}`, 6, 15 * 60),
    ]);
    if (limits.some((limit) => !limit.allowed)) {
      const retryAfterSeconds = Math.max(
        ...limits.map((limit) => limit.retryAfterSeconds),
      );
      return NextResponse.json(
        { error: "Đăng nhập quá nhiều lần. Hãy thử lại sau." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        },
      );
    }
    const invalidLogin = (message: string) =>
      NextResponse.json({ error: message }, { status: 401 });
    if (
      !/^[a-z0-9._-]{3,32}$/.test(username) ||
      typeof body.password !== "string" ||
      !body.password
    )
      return invalidLogin("Tên đăng nhập hoặc mật khẩu chưa chính xác.");
    if (process.env.ERP_DESKTOP_BUILD === "true") {
      const gateway = process.env.ERP_DESKTOP_GATEWAY_URL;
      if (!gateway)
        return NextResponse.json(
          { error: "Desktop database service is not running." },
          { status: 503 },
        );
      const response = await fetch(`${gateway}/desktop/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password: body.password }),
        signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && response.status === 401)
        return invalidLogin(
          result.error || "Tên đăng nhập hoặc mật khẩu chưa chính xác.",
        );
      if (!response.ok)
        return NextResponse.json(
          {
            error:
              result.error || "Tên đăng nhập hoặc mật khẩu chưa chính xác.",
          },
          { status: response.status },
        );
      if (result.user_id) {
        await recordActivityAuthEvent({
          userId: result.user_id,
          accessToken: result.access_token,
          event: "login",
          userAgent: request.headers.get("user-agent"),
        });
      }
      return NextResponse.json(result);
    }
    const { data: profile } = await admin
      .from("profiles")
      .select("id,is_active")
      .eq("username", username)
      .maybeSingle();
    if (!profile?.is_active)
      return invalidLogin("Tên đăng nhập hoặc mật khẩu chưa chính xác.");
    const { data: account } = await admin.auth.admin.getUserById(profile.id);
    if (!account.user?.email)
      return invalidLogin("Tên đăng nhập hoặc mật khẩu chưa chính xác.");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey)
      return NextResponse.json(
        { error: "Ứng dụng chưa được cấu hình Supabase." },
        { status: 503 },
      );
    const auth = createAuthClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await auth.auth.signInWithPassword({
      email: account.user.email,
      password: body.password,
    });
    if (error || !data.session)
      return invalidLogin("Tên đăng nhập hoặc mật khẩu chưa chính xác.");
    await recordActivityAuthEvent({
      userId: profile.id,
      accessToken: data.session.access_token,
      event: "login",
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể đăng nhập lúc này." },
      { status: 500 },
    );
  }
}
