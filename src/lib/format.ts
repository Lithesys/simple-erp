export function formatVnd(value: number) {
  return (
    new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(
      Math.round(value),
    ) + " ₫"
  );
}

export function formatQuantity(value: number) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(
    value,
  );
}

export function todayLocal() {
  const now = new Date();
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now);
}
