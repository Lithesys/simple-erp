export function productDetailsHref(productSku: string, productId: string) {
  const params = new URLSearchParams({
    q: productSku,
    openProduct: productId,
  });
  return `/management/products?${params.toString()}`;
}

export function productManagementListHref(
  isMobileRoute: boolean,
  params: URLSearchParams,
  hash = "",
) {
  const pathname = isMobileRoute
    ? "/mobile/management/products"
    : "/management/products";
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ""}${hash}`;
}

function mobileDetailsHref(
  kind: "product" | "order",
  id: string,
  returnTo?: string,
) {
  const params = new URLSearchParams();
  if (returnTo?.startsWith("/mobile/") && !returnTo.startsWith("//"))
    params.set("returnTo", returnTo);
  const query = params.toString();
  return `/mobile/${kind}/${encodeURIComponent(id)}${query ? `?${query}` : ""}`;
}

export function mobileProductDetailsHref(productId: string, returnTo?: string) {
  return mobileDetailsHref("product", productId, returnTo);
}

export function mobileOrderDetailsHref(orderId: string, returnTo?: string) {
  return mobileDetailsHref("order", orderId, returnTo);
}

export function mobileDetailReturnHref(search: string, fallback: string) {
  const returnTo = new URLSearchParams(search).get("returnTo");
  if (!returnTo?.startsWith("/mobile/") || returnTo.startsWith("//"))
    return fallback;
  const parsed = new URL(returnTo, "https://mobile.invalid");
  if (
    parsed.origin !== "https://mobile.invalid" ||
    !parsed.pathname.startsWith("/mobile/")
  )
    return fallback;
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function orderDetailsHref(
  orderId: string,
  orderNo: string | null,
  sourceDate: string | null,
) {
  const params = new URLSearchParams({
    orderId,
    status: "all",
  });
  if (orderNo) params.set("invoice", orderNo);
  if (sourceDate) {
    params.set("from", sourceDate);
    params.set("to", sourceDate);
  }
  return `/management/orders?${params.toString()}`;
}

export function purchaseOrderDetailsHref(
  purchaseOrderId: string,
  purchaseNo: string | null,
) {
  const params = new URLSearchParams({
    purchaseOrderId,
    status: "all",
  });
  if (purchaseNo) params.set("q", purchaseNo);
  return `/management/purchase?${params.toString()}`;
}
