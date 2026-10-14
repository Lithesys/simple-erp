"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getResponsiveRoute, toDesktopRoute } from "@/lib/mobile-routes";

export function useAppRoute() {
  const pathname = usePathname();
  const router = useRouter();
  const isMobileRoute = pathname.startsWith("/mobile/");
  const desktopPathname = toDesktopRoute(pathname);

  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 720px)");
    const synchronizeRoute = () => {
      const nextPath = getResponsiveRoute(pathname, viewport.matches);
      if (nextPath && nextPath !== pathname) {
        router.replace(
          `${nextPath}${window.location.search}${window.location.hash}`,
        );
      }
    };

    synchronizeRoute();
    viewport.addEventListener("change", synchronizeRoute);
    return () => viewport.removeEventListener("change", synchronizeRoute);
  }, [pathname, router]);

  return { pathname, isMobileRoute, desktopPathname };
}
