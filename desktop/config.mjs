function normalizedUrl(value) {
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return "";
  }
}

export function mergeSavedConfig(input, connection) {
  const sameMode = connection?.mode === input.mode ? connection : {};
  const supabaseUrl = input.supabaseUrl?.trim() || sameMode.supabaseUrl || "";
  const canReuseSupabaseKey =
    input.mode === "supabase" &&
    normalizedUrl(supabaseUrl) === normalizedUrl(sameMode.supabaseUrl || "");
  return {
    ...sameMode,
    ...input,
    connectionString:
      input.connectionString?.trim() || sameMode.connectionString || "",
    supabaseUrl,
    anonKey:
      input.anonKey?.trim() ||
      (canReuseSupabaseKey ? sameMode.anonKey : "") ||
      "",
    serviceRoleKey:
      input.serviceRoleKey?.trim() ||
      (canReuseSupabaseKey ? sameMode.serviceRoleKey : "") ||
      "",
    groqApiKey: connection?.groqApiKey || "",
  };
}
