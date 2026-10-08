export const REPORTING_TIME_ZONE = "Asia/Bangkok";

export function getReportingDate(date: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addCalendarDays(date: string, days: number) {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) throw new Error("Ngày không hợp lệ.");
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function getReportingRangeBounds(from: string, to: string) {
  return {
    start: from ? `${from}T00:00:00+07:00` : undefined,
    endExclusive: to ? `${addCalendarDays(to, 1)}T00:00:00+07:00` : undefined,
  };
}

export type DashboardOrder = {
  total: number;
  order_profit_snapshots?: { profit: number } | null;
};

export function summarizeDashboardOrders(orders: DashboardOrder[]) {
  return orders.reduce(
    (summary, order) => ({
      revenue: summary.revenue + Number(order.total || 0),
      orderCount: summary.orderCount + 1,
      profit:
        summary.profit + Number(order.order_profit_snapshots?.profit || 0),
    }),
    { revenue: 0, orderCount: 0, profit: 0 },
  );
}
