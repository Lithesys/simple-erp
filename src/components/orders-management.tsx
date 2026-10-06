'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Printer, Search, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';

type Order = { id: string; order_no: string; customer_name: string; price_list_name: string; subtotal: number; discount: number; total: number; created_at: string; cashier_id: string };
type Line = { id: string; sku: string; product_name: string; unit: string; quantity: number; unit_price: number; line_total: number };

export function OrdersManagement({ canReadAll, userId }: { canReadAll: boolean; userId: string }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Order[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(1); const [size, setSize] = useState(20);
  const [query, setQuery] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [selected, setSelected] = useState<Order | null>(null); const [items, setItems] = useState<Line[]>([]); const [error, setError] = useState('');
  const load = useCallback(async (nextPage = page, nextSize = size, nextQuery = query, nextFrom = from, nextTo = to) => {
    const urlPage = Math.max(1, nextPage); const urlSize = nextSize; const urlQuery = nextQuery; const urlFrom = nextFrom; const urlTo = nextTo;
    const lower = (urlPage - 1) * urlSize; let request = supabase.from('orders').select('id,order_no,customer_name,price_list_name,subtotal,discount,total,created_at,cashier_id', { count: 'exact' }).eq('status', 'completed').order('created_at', { ascending: false }).range(lower, lower + urlSize - 1);
    if (!canReadAll) request = request.eq('cashier_id', userId);
    if (urlQuery.trim()) { const safe = urlQuery.trim().replace(/[%_,()]/g, ''); request = request.or('order_no.ilike.%' + safe + '%,customer_name.ilike.%' + safe + '%'); }
    if (urlFrom) request = request.gte('created_at', urlFrom + 'T00:00:00+07:00');
    if (urlTo) request = request.lte('created_at', urlTo + 'T23:59:59.999+07:00');
    const { data, count, error: loadError } = await request;
    if (loadError) setError(loadError.message); else { setRows((data || []) as Order[]); setTotal(count || 0); setError(''); }
    setPage(urlPage); setSize(urlSize); setQuery(urlQuery); setFrom(urlFrom); setTo(urlTo);
    const next = new URLSearchParams(); if (urlPage > 1) next.set('page', String(urlPage)); if (urlSize !== 20) next.set('size', String(urlSize)); if (urlQuery) next.set('q', urlQuery); if (urlFrom) next.set('from', urlFrom); if (urlTo) next.set('to', urlTo); window.history.replaceState(null, '', '/management/orders' + (next.size ? '?' + next.toString() : ''));
  }, [canReadAll, from, page, query, size, supabase, to, userId]);
  useEffect(() => { const params = new URLSearchParams(window.location.search); const parsedSize = Number(params.get('size')); void load(Math.max(1, Number(params.get('page')) || 1), [20,50,100].includes(parsedSize) ? parsedSize : 20, params.get('q') || '', params.get('from') || '', params.get('to') || ''); }, []);
  async function open(order: Order) { setSelected(order); const { data, error: itemError } = await supabase.from('order_items').select('id,sku,product_name,unit,quantity,unit_price,line_total').eq('order_id', order.id); if (itemError) setError(itemError.message); else setItems((data || []) as Line[]); }
  function change(next: Partial<{ page: number; size: number; query: string; from: string; to: string }>) { const newPage = next.page ?? (next.query !== undefined || next.from !== undefined || next.to !== undefined ? 1 : page); const newSize = next.size ?? size; const newQuery = next.query ?? query; const newFrom = next.from ?? from; const newTo = next.to ?? to; void load(newPage,newSize,newQuery,newFrom,newTo); }
  return <>
    <div className="page-heading"><div><h1>Đơn hàng hoàn thành</h1><p>Tra cứu hóa đơn đã được thanh toán.</p></div><span className="badge badge-green">{total} đơn</span></div>
    <div className="toolbar"><label style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1 }}><Search size={16} className="muted" /><input className="field" style={{ width: '100%' }} placeholder="Mã đơn hoặc tên khách hàng" value={query} onChange={(e) => change({ query: e.target.value })} /></label><label className="muted" style={{ fontSize: 11 }}>Từ <input className="field" type="date" value={from} onChange={(e) => change({ from: e.target.value })} /></label><label className="muted" style={{ fontSize: 11 }}>Đến <input className="field" type="date" value={to} onChange={(e) => change({ to: e.target.value })} /></label></div>
    {error && <div className="alert" style={{ marginBottom: 12 }}>{error}</div>}
    <section className="card table-wrap"><table><thead><tr><th>Mã đơn</th><th>Thời gian</th><th>Khách hàng</th><th>Bảng giá</th><th>Giảm giá</th><th>Tổng tiền</th><th></th></tr></thead><tbody>{rows.map((order) => <tr key={order.id}><td style={{ fontWeight: 650 }}>{order.order_no}</td><td>{new Date(order.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td><td>{order.customer_name}</td><td>{order.price_list_name}</td><td>{formatVnd(order.discount)}</td><td style={{ fontWeight: 650 }}>{formatVnd(order.total)}</td><td><button className="btn btn-quiet" title="Xem chi tiết" onClick={() => open(order)}><Eye size={16} /></button></td></tr>)}{rows.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 35 }}>Chưa có đơn hàng phù hợp.</td></tr>}</tbody></table>
      <div className="pagination"><span>Trang {page} · {total} đơn hàng</span><div style={{ display: 'flex', gap: 8 }}><select className="field" style={{ height: 32 }} value={size} onChange={(e) => change({ size: Number(e.target.value) })}><option value={20}>20 / trang</option><option value={50}>50 / trang</option><option value={100}>100 / trang</option></select><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page <= 1} onClick={() => change({ page: page - 1 })}><ChevronLeft size={15} /></button><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page * size >= total} onClick={() => change({ page: page + 1 })}><ChevronRight size={15} /></button></div></div>
    </section>
    {selected && <div className="modal-backdrop no-print"><section className="modal card"><div className="modal-title"><div><h2>Đơn hàng {selected.order_no}</h2><div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{new Date(selected.created_at).toLocaleString('vi-VN')} · {selected.customer_name}</div></div><button className="btn btn-quiet" onClick={() => setSelected(null)}><X size={18} /></button></div>
      <table style={{ minWidth: 0 }}><thead><tr><th>Sản phẩm</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.product_name}<div className="muted" style={{ fontSize: 10 }}>{item.sku}</div></td><td>{formatQuantity(item.quantity)} {item.unit}</td><td>{formatVnd(item.unit_price)}</td><td>{formatVnd(item.line_total)}</td></tr>)}</tbody></table>
      <div style={{ display: 'grid', gap: 8, marginTop: 15 }}><div className="summary-row"><span>Tổng tiền hàng</span><b>{formatVnd(selected.subtotal)}</b></div><div className="summary-row"><span>Giảm giá</span><b>{formatVnd(selected.discount)}</b></div><div className="summary-row"><b>Khách cần trả</b><b>{formatVnd(selected.total)}</b></div></div>
      <div className="form-actions"><button className="btn btn-secondary" onClick={() => setSelected(null)}>Đóng</button><button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> In lại hóa đơn</button></div>
    </section></div>}
    {selected && <article className="print-only" style={{ fontFamily: 'Arial, sans-serif', color: '#111', fontSize: 11 }}>
      <div style={{ textAlign: 'center', borderBottom: '1px dashed #555', paddingBottom: 9, marginBottom: 8 }}><b style={{ fontSize: 15 }}>LAN DUY LINH</b><div>HÓA ĐƠN BÁN HÀNG</div><div>{new Date(selected.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</div></div>
      <div>Mã đơn: {selected.order_no}</div><div>Khách hàng: {selected.customer_name}</div><div>Bảng giá: {selected.price_list_name}</div>
      <table style={{ minWidth: 0, fontSize: 10, marginTop: 9 }}><thead><tr><th style={{ padding: '4px 1px' }}>Hàng hóa</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>SL</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Giá</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Tiền</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td style={{ padding: '5px 1px' }}>{item.product_name}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatQuantity(item.quantity)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(item.unit_price)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(item.line_total)}</td></tr>)}</tbody></table>
      <div style={{ borderTop: '1px dashed #555', paddingTop: 7, marginTop: 7 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tổng tiền hàng</span><b>{formatVnd(selected.subtotal)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}><span>Giảm giá</span><b>{formatVnd(selected.discount)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginTop: 6 }}><b>THANH TOÁN</b><b>{formatVnd(selected.total)}</b></div></div><div style={{ textAlign: 'center', marginTop: 15 }}>Xin cảm ơn quý khách!</div>
    </article>}
  </>;
}
