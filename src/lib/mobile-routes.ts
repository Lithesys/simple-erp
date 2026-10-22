const routePairs = [
  ["/account", "/mobile/account"],
  ["/activity-history", "/mobile/activity-history"],
  ["/dashboard", "/mobile/dashboard"],
  ["/debt", "/mobile/debt"],
  ["/management/accounts", "/mobile/management/accounts"],
  ["/management/customers", "/mobile/management/customers"],
  ["/management/orders", "/mobile/management/orders"],
  ["/management/price-lists", "/mobile/management/price-lists"],
  ["/management/products", "/mobile/management/products"],
  ["/management/purchase", "/mobile/purchases"],
  ["/stock-check", "/mobile/stock-check"],
  ["/management/roles", "/mobile/management/roles"],
  ["/pos", "/mobile/pos"],
] as const;

const desktopDetailFallbacks = [
  ["/mobile/product", "/management/products"],
  ["/mobile/order", "/management/orders"],
  ["/mobile/debt", "/debt"],
] as const;

const desktopMobileDetailRoutes = [
  ["/management/products", "/mobile/product"],
  ["/management/orders", "/mobile/order"],
] as const;

const legacyMobileRoutes = [
  ["/mobile/management/purchase", "/management/purchase", "/mobile/purchases"],
] as const;

function mapRoute(pathname: string, from: string, to: string) {
  if (pathname === from) return to;
  if (pathname.startsWith(`${from}/`))
    return `${to}${pathname.slice(from.length)}`;
  return null;
}

export function toMobileRoute(pathname: string) {
  for (const [legacyRoute, , mobileRoute] of legacyMobileRoutes) {
    const mapped = mapRoute(pathname, legacyRoute, mobileRoute);
    if (mapped) return mapped;
  }
  for (const [desktopRoute, mobileRoute] of desktopMobileDetailRoutes) {
    if (pathname.startsWith(`${desktopRoute}/`))
      return `${mobileRoute}${pathname.slice(desktopRoute.length)}`;
  }
  for (const [desktopRoute, mobileRoute] of routePairs) {
    const mapped = mapRoute(pathname, desktopRoute, mobileRoute);
    if (mapped) return mapped;
  }
  return pathname.startsWith("/mobile/") ? pathname : null;
}

export function toDesktopRoute(pathname: string) {
  for (const [legacyRoute, desktopRoute] of legacyMobileRoutes) {
    const mapped = mapRoute(pathname, legacyRoute, desktopRoute);
    if (mapped) return mapped;
  }
  for (const [desktopRoute, mobileRoute] of routePairs) {
    const mapped = mapRoute(pathname, mobileRoute, desktopRoute);
    if (mapped) return mapped;
  }
  for (const [mobileDetailRoute, desktopListRoute] of desktopDetailFallbacks) {
    const mapped = mapRoute(pathname, mobileDetailRoute, desktopListRoute);
    if (mapped && pathname !== mobileDetailRoute) return mapped;
  }
  return pathname;
}

export function getResponsiveRoute(pathname: string, isMobile: boolean) {
  return isMobile ? toMobileRoute(pathname) : toDesktopRoute(pathname);
}

function getMobileReturnTo(search: string) {
  const returnTo = new URLSearchParams(search).get("returnTo");
  if (!returnTo?.startsWith("/mobile/") || returnTo.startsWith("//"))
    return null;

  const parsed = new URL(returnTo, "https://mobile.invalid");
  if (
    parsed.origin !== "https://mobile.invalid" ||
    !parsed.pathname.startsWith("/mobile/")
  )
    return null;

  return parsed;
}

export function getResponsiveHref(
  pathname: string,
  search: string,
  hash: string,
  isMobile: boolean,
) {
  const nextPath = getResponsiveRoute(pathname, isMobile);
  if (!nextPath) return `${pathname}${search}${hash}`;
  if (isMobile || !pathname.startsWith("/mobile/"))
    return `${nextPath}${search}${hash}`;

  const detailFallback = desktopDetailFallbacks.find(([mobileRoute]) =>
    pathname.startsWith(`${mobileRoute}/`),
  );
  if (!detailFallback) return `${nextPath}${search}${hash}`;

  const returnTo = getMobileReturnTo(search);
  if (returnTo) {
    const desktopReturnPath = toDesktopRoute(returnTo.pathname);
    if (desktopReturnPath !== returnTo.pathname) {
      return `${desktopReturnPath}${returnTo.search}${returnTo.hash}`;
    }
  }

  const safeSearchParams = new URLSearchParams(search);
  safeSearchParams.delete("returnTo");
  const safeSearch = safeSearchParams.size
    ? `?${safeSearchParams.toString()}`
    : "";
  return `${detailFallback[1]}${pathname.slice(detailFallback[0].length)}${safeSearch}${hash}`;
}
