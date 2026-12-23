import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function consumeServerRateLimit(
  client: SupabaseClient,
  key: string,
  limit: number,
  windowSeconds: number,
) {
  const bucketKey = createHash("sha256").update(key).digest("hex");
  const { data, error } = await client.rpc("consume_rate_limit", {
    p_bucket_key: bucketKey,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (!result || typeof result.allowed !== "boolean") {
    throw new Error("The persistent rate limit did not return a result.");
  }
  return {
    allowed: result.allowed,
    retryAfterSeconds: Number(result.retry_after_seconds) || 0,
  };
}
