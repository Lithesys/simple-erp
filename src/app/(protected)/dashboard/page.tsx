'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';

type Order = { id: string; total: number; subtotal: number; created_at: string };
type Sold = { product_name: string; quantity: number };

export default function DashboardPage() {
  const supabase = createClient();
  const [orders, setOrders] = useState<Order[]>([]);
  const [sold, setSold] = useState<Sold[]>([]);
  const [soldKinds, setSoldKinds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void (async () => {
      const start = `${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())}T00:00:00+07:00`;
      const [orderResult, soldResult] = await Promise.all([
        supabase.from('orders').select('id,total,subtotal,created_at').eq('status', 'completed').gte('created_at', start).order('created_at', { ascending: true }).limit(5000),
        supabase.from('order_items').select('product_name,quantity,orders!inner(created_at,status)').eq('orders.status', 'completed').gte('orders.created_at', start).limit(10000),
      ]);
      if (!active) return;
      if (orderResult.error || soldResult.error) setError('Không tải được thống kê. Kiểm tra quyền truy cập và kết nối cơ sở dữ liệu.');
      else {
        setOrders((orderResult.data ?? []) as Order[]);
        const totals = new Map<string, number>();
        for (const line of (soldResult.data ?? []) as unknown as Sold[]) totals.set(line.product_name, (totals.get(line.product_name) ?? 0) + Number(line.quantity));
        setSoldKinds(totals.size);
        setSold([...totals].map(([product_name, quantity]) => ({ product_name, quantity })).sort((a, b) => b.quantity - a.quantity).slice(0, 8));
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [supabase]);
  const sales = orders.reduce((sum, order) => sum + Number(order.total), 0);
  const chart = useMemo(() => {
    const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' });
    return Array.from({ length: 24 }, (_, hour) => ({ hour: `${String(hour).padStart(2, '0')}:00`, revenue: orders.filter((order) => Number(hourFormatter.format(new Date(order.created_at))) === hour).reduce((sum, order) => sum + Number(order.total), 0) }));
  }, [orders]);
  return <>
    <div className="page-heading"><div><h1>Tổng quan</h1><p>Doanh thu và lượng hàng hóa đã bán hôm nay.</p></div><span className="badge">{new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span></div>
    {error && <div className="alert" role="alert">{error}</div>}
    <section className="dashboard-metrics"><article className="card dashboard-metric"><span>Doanh thu hôm nay</span><strong>{loading ? '…' : formatVnd(sales)}</strong></article><article className="card dashboard-metric"><span>Số đơn đã thanh toán</span><strong>{loading ? '…' : formatQuantity(orders.length)}</strong></article><article className="card dashboard-metric"><span>Số loại hàng đã bán</span><strong>{loading ? '…' : formatQuantity(soldKinds)}</strong></article></section>
    <section className="card dashboard-card"><h2>Doanh thu theo giờ</h2><div className="dashboard-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" /><XAxis dataKey="hour" interval={2} tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={(value: number) => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(value)} /><Tooltip formatter={(value) => formatVnd(Number(value))} /><Bar dataKey="revenue" name="Doanh thu" fill="var(--primary)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
    <section className="card table-wrap dashboard-products"><h2>Sản lượng bán theo hàng hóa</h2><table><thead><tr><th>Hàng hóa</th><th>Số lượng bán</th></tr></thead><tbody>{sold.map((item) => <tr key={item.product_name}><td>{item.product_name}</td><td>{formatQuantity(item.quantity)}</td></tr>)}{!loading && sold.length === 0 && <tr><td colSpan={2} className="muted" style={{ textAlign: 'center' }}>Chưa có hàng bán hôm nay.</td></tr>}</tbody></table></section>
  </>;
}
