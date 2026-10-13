export function productDetailsHref(productSku: string, productId: string) {
  const params = new URLSearchParams({
    q: productSku,
    openProduct: productId,
  });
  return `/management/products?${params.toString()}`;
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
