"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getUserPermissions } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";

export type UserAccess = NonNullable<
  Awaited<ReturnType<typeof getUserPermissions>>
>;

export function useUserAccess() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [access, setAccess] = useState<UserAccess | undefined>();

  useEffect(() => {
    let active = true;

    const refreshAccess = () => {
      getUserPermissions().then((value) => {
        if (!active) return;
        setAccess(value ?? undefined);
        if (!value) router.replace("/login");
      });
    };

    refreshAccess();
    const { data: listener } = supabase.auth.onAuthStateChange(refreshAccess);

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router, supabase]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  }, [router, supabase]);

  return { access, signOut };
}
