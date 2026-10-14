"use client";

import { useEffect } from "react";
import { getPageTitle } from "../navigation-config";

export function useDocumentTitle(desktopPathname: string) {
  useEffect(() => {
    const pageTitle = getPageTitle(desktopPathname);
    document.title = pageTitle ? `${pageTitle} · Lan Duy Linh` : "Lan Duy Linh";
  }, [desktopPathname]);
}
