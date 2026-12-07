"use client";

import { createClient } from "@/lib/data/client";
import type { Permission } from "@/lib/types";
import type { User } from "@supabase/supabase-js";

type UserPermissions = {
  user: User;
  name: string;
  role: string;
  permissions: Permission[];
  can: (permission: Permission) => boolean;
};

const USER_PERMISSIONS_CACHE_MS = 30_000;
const userPermissionsRequests = new Map<
  string,
  Promise<UserPermissions | null>
>();
const userPermissionsCache = new Map<
  string,
  { value: UserPermissions | null; expiresAt: number }
>();

export async function getUserPermissions({
  throwOnError = false,
}: { throwOnError?: boolean } = {}) {
  const supabase = createClient();
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const requestKey = session?.user.id ?? "anonymous";
    const cached = userPermissionsCache.get(requestKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    let request = userPermissionsRequests.get(requestKey);
    if (!request) {
      request = (async () => {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) return null;
        const { data, error } = await supabase.rpc("current_user_access");
        if (error) throw error;
        if (!data?.[0]?.is_active) return null;
        return {
          user,
          name: data[0].display_name || user.email || "Tài khoản",
          role: data[0].role_name as string,
          permissions: data[0].permissions as Permission[],
          can: (permission: Permission) =>
            (data[0].permissions as Permission[]).includes(permission),
        };
      })()
        .then((value) => {
          // The app shell and the route page both request access during mount.
          // Share the result briefly to avoid duplicate auth and RPC traffic.
          userPermissionsCache.set(requestKey, {
            value,
            expiresAt: Date.now() + USER_PERMISSIONS_CACHE_MS,
          });
          return value;
        })
        .finally(() => userPermissionsRequests.delete(requestKey));
      userPermissionsRequests.set(requestKey, request);
    }

    return await request;
  } catch (error) {
    if (throwOnError) throw error;
    return null;
  }
}
