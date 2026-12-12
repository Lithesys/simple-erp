export type ProductTableLoadReason = "user-request" | "background-sync";

/** Keep interaction-driven refreshes visible while cache sync stays non-blocking. */
export function shouldShowProductTableRefreshOverlay(
  reason: ProductTableLoadReason,
) {
  return reason === "user-request";
}
