const routePairs = [
  ["/account", "/mobile/account"],
  ["/dashboard", "/mobile/dashboard"],
  ["/debt", "/mobile/debt"],
  ["/management/accounts", "/mobile/management/accounts"],
  ["/management/customers", "/mobile/management/customers"],
  ["/management/orders", "/mobile/management/orders"],
  ["/management/price-lists", "/mobile/management/price-lists"],
  ["/management/products", "/mobile/management/products"],
  ["/management/purchase", "/mobile/management/purchase"],
  ["/management/roles", "/mobile/management/roles"],
  ["/pos", "/mobile/pos"],
] as const;

function mapRoute(pathname: string, from: string, to: string) {
  if (pathname === from) return to;
  if (pathname.startsWith(`${from}/`))
    return `${to}${pathname.slice(from.length)}`;
  return null;
}

export function toMobileRoute(pathname: string) {
  for (const [desktopRoute, mobileRoute] of routePairs) {
    const mapped = mapRoute(pathname, desktopRoute, mobileRoute);
    if (mapped) return mapped;
  }
  return pathname.startsWith("/mobile/") ? pathname : null;
}

export function toDesktopRoute(pathname: string) {
  for (const [desktopRoute, mobileRoute] of routePairs) {
    const mapped = mapRoute(pathname, mobileRoute, desktopRoute);
    if (mapped) return mapped;
  }
  return pathname;
}

export function getResponsiveRoute(pathname: string, isMobile: boolean) {
  return isMobile ? toMobileRoute(pathname) : toDesktopRoute(pathname);
}
