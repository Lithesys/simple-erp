import { createBrowserClient } from "@supabase/ssr";
import { AUTH_SESSION_COOKIE_OPTIONS } from "@/lib/supabase/auth-cookie-options";

export function createClient() {
  if (browserClient) return browserClient;
  browserClient = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "supabase-not-configured",
    { cookieOptions: AUTH_SESSION_COOKIE_OPTIONS },
  );
  return browserClient;
}

let browserClient: ReturnType<typeof createBrowserClient> | undefined;

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
