"use client";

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
import { formatDate } from "@/lib/date";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { getUserPermissions } from "@/lib/auth";
import { canAccessPage } from "@/lib/access-control";

type Order = {
  id: string;
  total: number;
  subtotal: number;
  created_at: string;
};
type Sold = { product_name: string; quantity: number };

export default function DashboardPage() {
  const [access, setAccess] =
    useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  useEffect(() => {
    getUserPermissions().then(setAccess);
  }, []);
  const supabase = createClient();
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
  }).format(new Date());
  const {
    data,
    isLoading: loading,
    error: queryError,
  } = useQuery({
    queryKey: ["dashboard", today],
    queryFn: async () => {
      const start = `${today}T00:00:00+07:00`;
      const [orderResult, soldResult] = await Promise.all([
        supabase
          .from("orders")
          .select("id,total,subtotal,created_at")
          .eq("status", "completed")
          .gte("created_at", start)
          .order("created_at", { ascending: true })
          .limit(5000),
        supabase
          .from("order_items")
          .select("product_name,quantity,orders!inner(created_at,status)")
          .eq("orders.status", "completed")
          .gte("orders.created_at", start)
          .limit(10000),
      ]);
      if (orderResult.error || soldResult.error)
        throw new Error(
          "Không tải được thống kê. Kiểm tra quyền truy cập và kết nối cơ sở dữ liệu.",
        );
      const totals = new Map<string, number>();
      for (const line of (soldResult.data ?? []) as unknown as Sold[])
        totals.set(
          line.product_name,
          (totals.get(line.product_name) ?? 0) + Number(line.quantity),
        );
      return {
        orders: (orderResult.data ?? []) as Order[],
        soldKinds: totals.size,
        sold: [...totals]
          .map(([product_name, quantity]) => ({ product_name, quantity }))
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 8),
      };
    },
  });
  const orders = useMemo(() => data?.orders ?? [], [data?.orders]);
  const sold = data?.sold ?? [];
  const soldKinds = data?.soldKinds ?? 0;
  const error = queryError instanceof Error ? queryError.message : "";
  const sales = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const chart = useMemo(() => {
    const hourFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok",
      hour: "2-digit",
      hourCycle: "h23",
    });
    return Array.from({ length: 24 }, (_, hour) => ({
      hour: `${String(hour).padStart(2, "0")}:00`,
      revenue: orders
        .filter(
          (order) =>
            Number(hourFormatter.format(new Date(order.created_at))) === hour,
        )
        .reduce((sum, order) => sum + Number(order.total), 0),
    }));
  }, [orders]);
  if (!access) return <LoadingSkeleton rows={6} />;
  if (!canAccessPage("dashboard", access.permissions))
    return (
      <div className="alert">
        Tài khoản không có quyền xem thống kê đơn hàng.
      </div>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Tổng quan</h1>
          <p>Doanh thu và lượng hàng hóa đã bán hôm nay.</p>
        </div>
        <span className="badge">{formatDate(new Date())}</span>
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
              <span>Doanh thu hôm nay</span>
              <strong>{formatVnd(sales)}</strong>
            </article>
            <article className="card dashboard-metric">
              <span>Số đơn đã thanh toán</span>
              <strong>{formatQuantity(orders.length)}</strong>
            </article>
            <article className="card dashboard-metric">
              <span>Số loại hàng đã bán</span>
              <strong>{formatQuantity(soldKinds)}</strong>
            </article>
          </section>
          <section className="card dashboard-card">
            <h2>Doanh thu theo giờ</h2>
            <div className="dashboard-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                  />
                  <XAxis dataKey="hour" interval={2} tick={{ fontSize: 11 }} />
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
            <h2>Sản lượng bán theo hàng hóa</h2>
            <table>
              <thead>
                <tr>
                  <th>Hàng hóa</th>
                  <th>Số lượng bán</th>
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
                      Chưa có hàng bán hôm nay.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
