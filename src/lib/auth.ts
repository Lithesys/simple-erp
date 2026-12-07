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

const userPermissionsRequests = new Map<
  string,
  Promise<UserPermissions | null>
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
      })().finally(() => userPermissionsRequests.delete(requestKey));
      userPermissionsRequests.set(requestKey, request);
    }

    return await request;
  } catch (error) {
    if (throwOnError) throw error;
    return null;
  }
}
