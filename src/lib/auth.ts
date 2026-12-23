"use client";

import { createClient } from "@/lib/data/client";
import type { Permission } from "@/lib/types";
import type { AuthChangeEvent, User } from "@supabase/supabase-js";

type UserPermissions = {
  user: User;
  name: string;
  role: string;
  permissions: Permission[];
  mustChangePassword: boolean;
  can: (permission: Permission) => boolean;
};

const USER_PERMISSIONS_CACHE_MS = 30_000;
let userPermissionsRequest: Promise<UserPermissions | null> | null = null;
let userPermissionsRequestEpoch = -1;
let userPermissionsEpoch = 0;
let userPermissionsCache: {
  value: UserPermissions | null;
  expiresAt: number;
} | null = null;
let authListenerAttached = false;

function clearUserPermissionsCache() {
  userPermissionsEpoch += 1;
  userPermissionsCache = null;
}

export function invalidateUserPermissionsCache() {
  clearUserPermissionsCache();
}

export async function getUserPermissions({
  throwOnError = false,
}: { throwOnError?: boolean } = {}) {
  const supabase = createClient();
  try {
    if (!authListenerAttached) {
      supabase.auth.onAuthStateChange((event: AuthChangeEvent) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT")
          clearUserPermissionsCache();
      });
      authListenerAttached = true;
    }

    const cached = userPermissionsCache;
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const requestEpoch = userPermissionsEpoch;
    let request =
      userPermissionsRequestEpoch === requestEpoch
        ? userPermissionsRequest
        : null;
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
          mustChangePassword: data[0].must_change_password === true,
          can: (permission: Permission) =>
            (data[0].permissions as Permission[]).includes(permission),
        };
      })()
        .then((value) => {
          // AppFrame and route pages share the same access lookup during mount
          // and navigation instead of repeating Auth and RPC requests.
          if (requestEpoch === userPermissionsEpoch)
            userPermissionsCache = {
              value,
              expiresAt: Date.now() + USER_PERMISSIONS_CACHE_MS,
            };
          return value;
        })
        .finally(() => {
          if (userPermissionsRequest === request) userPermissionsRequest = null;
        });
      userPermissionsRequest = request;
      userPermissionsRequestEpoch = requestEpoch;
    }

    return await request;
  } catch (error) {
    if (throwOnError) throw error;
    return null;
  }
}
