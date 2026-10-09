"use client";

import { AppTable } from "@/components/app-table";
import { AppInput } from "@/components/app-input";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { formatQuantity, formatVnd } from "@/lib/format";
import { DateRangeInput } from "@/components/date-range-input";
import { usePreference } from "@/lib/preferences";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { getUserPermissions } from "@/lib/auth";
import { canAccessPage } from "@/lib/access-control";
import {
  addCalendarDays,
  getReportingDate,
  getReportingRangeBounds,
  REPORTING_TIME_ZONE,
  summarizeDashboardOrders,
  type DashboardOrder,
} from "@/lib/dashboard-metrics";

type Order = DashboardOrder & { id: string; created_at: string };
type Sold = { product_name: string; quantity: number };
type DashboardRange = { from: string; to: string };
type ChartPoint = { label: string; revenue: number };

async function readAllPages<T>(
  loadPage: (
    from: number,
    to: number,
  ) => Promise<{ data: T[] | null; error: { message: string } | null }>,
) {
  const pageSize = 1000;
  const rows: T[] = [];
  let offset = 0;

  while (true) {
    const result = await loadPage(offset, offset + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
    offset += pageSize;
  }
}

function dateKeyInReportingZone(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function formatDateKey(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function buildRevenueChart(
  orders: Order[],
  range: DashboardRange,
): ChartPoint[] {
  const revenueByHour = new Map<number, number>();
  const revenueByDate = new Map<string, number>();
  const hourFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: REPORTING_TIME_ZONE,
    hour: "2-digit",
    hourCycle: "h23",
  });

  for (const order of orders) {
    const revenue = Number(order.total || 0);
    const dateKey = dateKeyInReportingZone(order.created_at);
    revenueByDate.set(dateKey, (revenueByDate.get(dateKey) || 0) + revenue);
    if (range.from && range.from === range.to && dateKey === range.from) {
      const hour = Number(hourFormatter.format(new Date(order.created_at)));
      revenueByHour.set(hour, (revenueByHour.get(hour) || 0) + revenue);
    }
  }

  if (range.from && range.from === range.to) {
    return Array.from({ length: 24 }, (_, hour) => ({
      label: `${String(hour).padStart(2, "0")}:00`,
      revenue: revenueByHour.get(hour) || 0,
    }));
  }

  const dateKeys = new Set(revenueByDate.keys());
  if (range.from && range.to) {
    let cursor = range.from;
    let daysAdded = 0;
    while (cursor <= range.to && daysAdded < 366) {
      dateKeys.add(cursor);
      cursor = addCalendarDays(cursor, 1);
      daysAdded += 1;
    }
  }

  return [...dateKeys].sort().map((date) => ({
    label: formatDateKey(date),
    revenue: revenueByDate.get(date) || 0,
  }));
}

export default function DashboardPage() {
  const [access, setAccess] =
    useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  const [range, setRange] = useState<DashboardRange>(() => {
    const today = getReportingDate();
    return { from: today, to: today };
  });
  const [productLimit, setProductLimit] = usePreference(
    "dashboard.products.limit",
    8,
  );
  const visibleProductLimit = Number.isFinite(Number(productLimit))
    ? Math.min(1000, Math.max(1, Math.floor(Number(productLimit))))
    : 8;

  useEffect(() => {
    getUserPermissions().then(setAccess);
  }, []);

  const supabase = createClient();
  const canViewDashboard = Boolean(
    access && canAccessPage("dashboard", access.permissions),
  );
  const canViewProfit = Boolean(
    access?.permissions.includes("products.cost.read"),
  );
  const { start, endExclusive } = getReportingRangeBounds(range.from, range.to);
  const {
    data,
    isLoading: loading,
    error: queryError,
  } = useQuery({
    queryKey: ["dashboard", range.from, range.to, canViewProfit],
    enabled: canViewDashboard,
    queryFn: async () => {
      const orderColumns =
        "id,total,created_at" +
        (canViewProfit ? ",order_profit_snapshots(profit)" : "");
      const [orders, soldLines] = await Promise.all([
        readAllPages<Order>(async (from, to) => {
          let request = supabase
            .from("orders")
            .select(orderColumns)
            .eq("status", "completed")
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to);
          if (start) request = request.gte("created_at", start);
          if (endExclusive) request = request.lt("created_at", endExclusive);
          const result = await request;
          return {
            data: result.data as unknown as Order[] | null,
            error: result.error,
          };
        }),
        readAllPages<Sold>(async (from, to) => {
          let request = supabase
            .from("order_items")
            .select("id,product_name,quantity,orders!inner(created_at,status)")
            .eq("orders.status", "completed")
            .order("id", { ascending: true })
            .range(from, to);
          if (start) request = request.gte("orders.created_at", start);
          if (endExclusive)
            request = request.lt("orders.created_at", endExclusive);
          const result = await request;
          return {
            data: result.data as unknown as Sold[] | null,
            error: result.error,
          };
        }),
      ]);

      const totals = new Map<string, number>();
      for (const line of soldLines)
        totals.set(
          line.product_name,
          (totals.get(line.product_name) ?? 0) + Number(line.quantity),
        );

      return {
        orders,
        metrics: summarizeDashboardOrders(orders),
        soldKinds: totals.size,
        sold: [...totals]
          .map(([product_name, quantity]) => ({ product_name, quantity }))
          .sort((a, b) => b.quantity - a.quantity),
      };
    },
  });

  const orders = useMemo(() => data?.orders ?? [], [data?.orders]);
  const sold = (data?.sold ?? []).slice(0, visibleProductLimit);
  const chart = useMemo(
    () => buildRevenueChart(orders, range),
    [orders, range],
  );
  const error = queryError instanceof Error ? queryError.message : "";

  if (!access) return <LoadingSkeleton rows={6} />;
  if (!canViewDashboard)
    return (
      <div className="alert">
        Tài khoản không có quyền xem thống kê đơn hàng.
      </div>
    );

  return (
    <>
      <div className="page-heading dashboard-heading">
        <div>
          <h1>Tổng quan</h1>
          <p>Số liệu bán hàng theo khoảng thời gian đã chọn.</p>
        </div>
        <DateRangeInput
          start={range.from}
          end={range.to}
          className="field date-range-field dashboard-date-range-field"
          ariaLabel="Khoảng thời gian báo cáo"
          onChange={(from, to) => setRange({ from, to })}
        />
      </div>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <section className="dashboard-metrics">
            <article className="card dashboard-metric">
              <span>Doanh thu</span>
              <strong>{formatVnd(data?.metrics.revenue ?? 0)}</strong>
            </article>
            <article className="card dashboard-metric">
              <span>Số đơn</span>
              <strong>{formatQuantity(data?.metrics.orderCount ?? 0)}</strong>
            </article>
            {canViewProfit && (
              <article className="card dashboard-metric">
                <span>Tiền lời</span>
                <strong>{formatVnd(data?.metrics.profit ?? 0)}</strong>
              </article>
            )}
          </section>
          <section className="card dashboard-card">
            <h2>
              Doanh thu theo{" "}
              {range.from && range.from === range.to ? "giờ" : "ngày"}
            </h2>
            <div className="dashboard-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                  />
                  <XAxis
                    dataKey="label"
                    interval="preserveStartEnd"
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value: number) =>
                      new Intl.NumberFormat("vi-VN", {
                        notation: "compact",
                      }).format(value)
                    }
                  />
                  <Tooltip formatter={(value) => formatVnd(Number(value))} />
                  <Bar
                    dataKey="revenue"
                    name="Doanh thu"
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="card table-wrap dashboard-products">
            <div className="dashboard-products-heading">
              <h2>Sản lượng bán theo hàng hóa</h2>
              <label className="dashboard-product-limit">
                <span>Số hàng hiển thị</span>
                <AppInput
                  className="field"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  aria-label="Số hàng hóa hiển thị"
                  value={visibleProductLimit}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setProductLimit(
                      Number.isFinite(value)
                        ? Math.min(1000, Math.max(1, Math.floor(value)))
                        : 8,
                    );
                  }}
                />
              </label>
            </div>
            <AppTable>
              <thead>
                <tr>
                  <th>Hàng hóa</th>
                  <th>Số lượng bán</th>
                </tr>
                <tr className="table-summary-row">
                  <th>Tổng (top {sold.length})</th>
                  <th>
                    {formatQuantity(
                      sold.reduce((sum, item) => sum + item.quantity, 0),
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sold.map((item) => (
                  <tr key={item.product_name}>
                    <td>{item.product_name}</td>
                    <td>{formatQuantity(item.quantity)}</td>
                  </tr>
                ))}
                {sold.length === 0 && (
                  <tr>
                    <td
                      colSpan={2}
                      className="muted"
                      style={{ textAlign: "center" }}
                    >
                      Chưa có hàng bán trong khoảng thời gian này.
                    </td>
                  </tr>
                )}
              </tbody>
            </AppTable>
          </section>
        </>
      )}
    </>
  );
}
