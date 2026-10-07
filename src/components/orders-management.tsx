'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pencil, Printer, X } from 'lucide-react';
import { toast } from 'react-toastify';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';
import { AppSelect } from '@/components/app-select';
import { DateRangeInput } from '@/components/date-range-input';
import { DataTable } from '@/components/data-table';
import { SearchInputField } from '@/components/search-input-field';
import { NumberInputField } from '@/components/number-input-field';
import { formatDateTime } from '@/lib/date';
import { useQueryClient } from '@tanstack/react-query';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { ConfirmDialog, type ConfirmRequest } from '@/components/confirm-dialog';
import { useDebounce } from '@/lib/debounce';
import { fetchCachedQuery } from '@/lib/query-cache';

type Order = { id: string; order_no: string; customer_name: string; customer_phone: string; customer_address: string; price_list_name: string; subtotal: number; discount: number; total: number; created_at: string; cashier_id: string };
type Line = { id: string; sku: string; product_name: string; unit: string; quantity: number; unit_price: number; line_total: number };

export function OrdersManagement({ canReadAll, canDelete, canEdit, userId }: { canReadAll: boolean; canDelete: boolean; canEdit: boolean; userId: string }) {
  const supabase = createClient();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Order[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(1); const [size, setSize] = useState(20);
  const [query, setQuery] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [selected, setSelected] = useState<Order | null>(null); const [items, setItems] = useState<Line[]>([]); const [error, setError] = useState('');
  const debouncedQuery = useDebounce(query);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const confirmAction = useRef<(() => Promise<void>) | null>(null);
  const [originalItems, setOriginalItems] = useState<Line[]>([]);
  const [summary, setSummary] = useState({ count: 0, subtotal: 0, total: 0 }); const [deleting, setDeleting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false); const [savingEdit, setSavingEdit] = useState(false);
  const [editCustomer, setEditCustomer] = useState({ name: '', phone: '', address: '' }); const [editDiscount, setEditDiscount] = useState('0');
  const load = useCallback(async (nextPage = page, nextSize = size, nextQuery = debouncedQuery, nextFrom = from, nextTo = to) => {
    setLoading(true);
    const urlPage = Math.max(1, nextPage); const urlSize = nextSize; const urlQuery = nextQuery; const urlFrom = nextFrom; const urlTo = nextTo;
    const lower = (urlPage - 1) * urlSize; let request = supabase.from('orders').select('id,order_no,customer_name,customer_phone,customer_address,price_list_name,subtotal,discount,total,created_at,cashier_id', { count: 'exact' }).eq('status', 'completed').order('created_at', { ascending: false }).range(lower, lower + urlSize - 1);
    if (!canReadAll) request = request.eq('cashier_id', userId);
    if (urlQuery.trim()) { const safe = urlQuery.trim().replace(/[%_,()]/g, ''); request = request.or('order_no.ilike.%' + safe + '%,customer_name.ilike.%' + safe + '%'); }
    if (urlFrom) request = request.gte('created_at', urlFrom + 'T00:00:00+07:00');
    if (urlTo) request = request.lte('created_at', urlTo + 'T23:59:59.999+07:00');
    const key = ['orders', userId, canReadAll, urlPage, urlSize, urlQuery, urlFrom, urlTo];
    try {
      const result = await queryClient.fetchQuery({ queryKey: key, staleTime: 30_000, queryFn: async () => {
        const response = await request;
        if (response.error) throw response.error;
        return { data: response.data || [], count: response.count || 0 };
      } });
      setRows(result.data as Order[]); setTotal(result.count); setError('');
      const summaryData = await queryClient.fetchQuery({ queryKey: ['orders-summary', userId, canReadAll, urlQuery, urlFrom, urlTo], staleTime: 30_000, queryFn: async () => {
        const response = await supabase.rpc('orders_summary', { p_query: urlQuery, p_from: urlFrom || null, p_to: urlTo || null });
        if (response.error) throw response.error;
        return response.data as { count: number; subtotal: number; total: number };
      } });
      setSummary(summaryData);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Không tải được đơn hàng.'); }
    setPage(urlPage); setSize(urlSize); if (urlQuery !== query) setQuery(urlQuery); setFrom(urlFrom); setTo(urlTo);
    setLoading(false);
    const next = new URLSearchParams(); if (urlPage > 1) next.set('page', String(urlPage)); if (urlSize !== 20) next.set('size', String(urlSize)); if (urlQuery) next.set('q', urlQuery); if (urlFrom) next.set('from', urlFrom); if (urlTo) next.set('to', urlTo); window.history.replaceState(null, '', '/management/orders' + (next.size ? '?' + next.toString() : ''));
  }, [canReadAll, debouncedQuery, from, page, queryClient, size, supabase, to, userId]);
  useEffect(() => { const params = new URLSearchParams(window.location.search); const parsedSize = Number(params.get('size')); const timer = window.setTimeout(() => { void load(Math.max(1, Number(params.get('page')) || 1), [20,50,100].includes(parsedSize) ? parsedSize : 20, params.get('q') || '', params.get('from') || '', params.get('to') || ''); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const open = useCallback(async (order: Order) => { setItems([]); setOriginalItems([]); setSelected(null); setEditing(false); try { const data = await fetchCachedQuery(queryClient, supabase, ['order-items', order.id], async () => { const result = await supabase.from('order_items').select('id,sku,product_name,unit,quantity,unit_price,line_total').eq('order_id', order.id); if (result.error) throw result.error; return result.data; }); const lines = (data || []) as Line[]; setItems(lines); setOriginalItems(lines); setSelected(order); setEditCustomer({ name: order.customer_name, phone: order.customer_phone || '', address: order.customer_address || '' }); setEditDiscount(String(order.discount)); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Không tải được chi tiết đơn hàng.'); } }, [queryClient, supabase]);
  async function saveOrderEdit() {
    if (!selected || savingEdit) return;
    setSavingEdit(true); setError('');
    const { data, error: editError } = await supabase.rpc('edit_order', { p_order_id: selected.id, p_lines: items.map((item) => ({ id: item.id, quantity: item.quantity })), p_discount: Number(editDiscount), p_customer_name: editCustomer.name, p_customer_phone: editCustomer.phone, p_customer_address: editCustomer.address });
    setSavingEdit(false);
    if (editError) { setError(editError.message); return; }
    const result = data as { subtotal: number; discount: number; total: number };
    await queryClient.invalidateQueries({ queryKey: ['order-items', selected.id] });
    const updated = { ...selected, customer_name: editCustomer.name.trim(), customer_phone: editCustomer.phone, customer_address: editCustomer.address, subtotal: Number(result.subtotal), discount: Number(result.discount), total: Number(result.total) };
    setSelected(updated); const updatedItems = items.filter((item) => item.quantity > 0).map((item) => ({ ...item, line_total: Math.round(Number(item.unit_price) * Number(item.quantity)) })); setItems(updatedItems); setOriginalItems(updatedItems);
    setEditing(false); toast.success('Đã cập nhật đơn hàng và tồn kho.');
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
    await queryClient.invalidateQueries({ queryKey: ['orders-summary'] });
    void load(page, size, query, from, to);
  }
  async function deleteOrder() {
    if (!selected || !canDelete || deleting) return;
    const target = selected;
    confirmAction.current = async () => {
    setDeleting(true); setError('');
    const removedOrder = target;
    const { error: deleteError } = await supabase.rpc('delete_order', { p_order_id: removedOrder.id });
    setDeleting(false);
    if (deleteError) { setError(deleteError.message); toast.error('Không xóa được đơn hàng.'); return; }
    setSelected(null); setItems([]);
    toast.success('Đã xóa ' + removedOrder.order_no + ' và hoàn số lượng về kho.');
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
    await queryClient.invalidateQueries({ queryKey: ['orders-summary'] });
    await load(rows.length === 1 && page > 1 ? page - 1 : page, size, query, from, to);
    };
    setConfirmRequest({ title: 'Xóa đơn hàng?', message: `Xóa ${target.order_no}? Số lượng hàng sẽ được hoàn lại kho.`, confirmLabel: 'Xóa đơn' });
  }
  function change(next: Partial<{ page: number; size: number; query: string; from: string; to: string }>) { const newPage = next.page ?? (next.query !== undefined || next.from !== undefined || next.to !== undefined ? 1 : page); const newSize = next.size ?? size; const newQuery = next.query ?? query; const newFrom = next.from ?? from; const newTo = next.to ?? to; if (next.query !== undefined) { setQuery(newQuery); setPage(newPage); return; } void load(newPage,newSize,debouncedQuery,newFrom,newTo); }
  useEffect(() => {
    if (!selected || editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      const index = rows.findIndex((row) => row.id === selected.id);
      const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (next) { event.preventDefault(); void open(next); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, rows, editing, open]);
  return <>
    <div className="page-heading"><div><h1>Đơn hàng hoàn thành</h1><p>Tra cứu hóa đơn đã được thanh toán.</p></div><span className="badge badge-green">{total} đơn</span></div>
    <div className="card" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 13 }}><span>{summary.count} đơn hàng · Tổng tiền hàng {formatVnd(summary.subtotal)}</span><b>Tổng thanh toán {formatVnd(summary.total)}</b></div>
    <div className="orders-workspace"><aside className="product-filters card"><label className="filter-label">Tìm và lọc đơn hàng</label><SearchInputField aria-label="Tìm mã đơn hoặc tên khách hàng" placeholder="Mã đơn hoặc tên khách hàng" value={query} onChange={(value) => change({ query: value })} /><DateRangeInput start={from} end={to} ariaLabel="Lọc đơn hàng theo ngày" onChange={(nextFrom, nextTo) => change({ from: nextFrom, to: nextTo })} /></aside><div>
    {error && <div className="alert" style={{ marginBottom: 12 }}>{error}</div>}
    {loading ? <LoadingSkeleton rows={7} /> : <section className="card table-wrap"><DataTable storageKey="orders" rows={rows} rowKey={(order) => order.id} empty="Chưa có đơn hàng phù hợp." columns={[
      { key: 'order_no', label: 'Mã đơn', value: (order) => order.order_no, render: (order) => <strong>{order.order_no}</strong> },
      { key: 'created_at', label: 'Thời gian', value: (order) => order.created_at, render: (order) => formatDateTime(order.created_at) },
      { key: 'customer', label: 'Khách hàng', value: (order) => order.customer_name, render: (order) => order.customer_name },
      { key: 'price_list', label: 'Bảng giá', value: (order) => order.price_list_name, render: (order) => order.price_list_name },
      { key: 'discount', label: 'Giảm giá', value: (order) => Number(order.discount), render: (order) => formatVnd(order.discount) },
      { key: 'total', label: 'Tổng tiền', value: (order) => Number(order.total), render: (order) => <strong>{formatVnd(order.total)}</strong> },
      { key: 'actions', label: '', hideable: false, render: (order: Order) => <button className="btn btn-quiet" title="Xem chi tiết" onClick={() => void open(order)}><Eye size={16} /></button> },
    ]} />
      <div className="pagination"><span>Trang {page} · {total} đơn hàng</span><div style={{ display: 'flex', gap: 8 }}><div style={{ width: 120 }}><AppSelect ariaLabel="Số đơn hàng trên trang" value={size} options={[20, 50, 100].map((value) => ({ value: String(value), label: value + ' / trang' }))} onChange={(value) => change({ size: Number(value) })} /></div><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page <= 1} onClick={() => change({ page: page - 1 })}><ChevronLeft size={15} /></button><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page * size >= total} onClick={() => change({ page: page + 1 })}><ChevronRight size={15} /></button></div></div>
    </section>}</div></div>
    {selected && <div className="modal-backdrop no-print" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelected(null); setEditing(false); } }} onClick={(event) => { if (event.target === event.currentTarget) { setSelected(null); setEditing(false); } }}><section className="modal card" onTouchStart={(event) => { (event.currentTarget as HTMLElement).dataset.touchY = String(event.touches[0].clientY); }} onTouchEnd={(event) => { const element = event.currentTarget as HTMLElement; const deltaY = event.changedTouches[0].clientY - Number(element.dataset.touchY || 0); if (Math.abs(deltaY) < 60 || editing) return; const index = rows.findIndex((row) => row.id === selected.id); const next = rows[index + (deltaY < 0 ? 1 : -1)]; if (next) void open(next); }}><div className="modal-title"><div><h2>Đơn hàng {selected.order_no}</h2><div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{formatDateTime(selected.created_at)} · {selected.customer_name}</div></div><div style={{ display: 'flex', alignItems: 'center' }}>{canEdit && !editing && <button className="btn btn-quiet" title="Sửa đơn hàng" onClick={() => setEditing(true)}><Pencil size={16} /></button>}<button className="btn btn-quiet" aria-label="Đóng chi tiết" onClick={() => { setSelected(null); setEditing(false); }}><X size={18} /></button></div></div>
      {editing ? <div className="order-edit-fields"><label className="form-label">Tên khách hàng<input className="field" value={editCustomer.name} onChange={(event) => setEditCustomer({ ...editCustomer, name: event.target.value })} /></label><label className="form-label">Số điện thoại<input className="field" value={editCustomer.phone} onChange={(event) => setEditCustomer({ ...editCustomer, phone: event.target.value })} /></label><label className="form-label">Địa chỉ<input className="field" value={editCustomer.address} onChange={(event) => setEditCustomer({ ...editCustomer, address: event.target.value })} /></label></div> : <p>Số điện thoại: {selected.customer_phone || '—'}<br />Địa chỉ: {selected.customer_address || '—'}</p>}
      <table style={{ minWidth: 0 }}><thead><tr><th>Sản phẩm</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td>{item.product_name}<div className="muted" style={{ fontSize: 10 }}>{item.sku}</div></td><td>{editing ? <NumberInputField min={0} step={0.001} value={item.quantity} onChange={(value) => setItems((current) => current.map((line) => line.id === item.id ? { ...line, quantity: Number(value) } : line))} /> : <>{formatQuantity(item.quantity)} {item.unit}</>}</td><td>{formatVnd(item.unit_price)}</td><td>{formatVnd(editing ? Number(item.unit_price) * Number(item.quantity) : item.line_total)}</td></tr>)}</tbody></table>
      <div style={{ display: 'grid', gap: 8, marginTop: 15 }}><div className="summary-row"><span>Tổng tiền hàng</span><b>{formatVnd(editing ? items.reduce((sum, item) => sum + Math.round(Number(item.unit_price) * Number(item.quantity)), 0) : selected.subtotal)}</b></div><div className="summary-row"><label htmlFor="order-edit-discount">Giảm giá</label>{editing ? <NumberInputField id="order-edit-discount" min={0} value={editDiscount} onChange={setEditDiscount} /> : <b>{formatVnd(selected.discount)}</b>}</div><div className="summary-row"><b>Khách cần trả</b><b>{formatVnd(editing ? items.reduce((sum, item) => sum + Math.round(Number(item.unit_price) * Number(item.quantity)), 0) - Number(editDiscount) : selected.total)}</b></div></div>
      {error && editing && <div className="alert" style={{ marginTop: 12 }}>{error}</div>}
      <div className="form-actions">{editing ? <><button className="btn btn-secondary" onClick={() => { setEditing(false); setItems(originalItems); setEditCustomer({ name: selected.customer_name, phone: selected.customer_phone || '', address: selected.customer_address || '' }); setEditDiscount(String(selected.discount)); }}>Hủy sửa</button><button className="btn btn-primary" disabled={savingEdit} onClick={() => void saveOrderEdit()}>{savingEdit ? 'Đang lưu…' : 'Lưu đơn hàng'}</button></> : <>{canDelete && <button className="btn btn-danger" disabled={deleting} onClick={() => void deleteOrder()}>{deleting ? 'Đang xóa…' : 'Xóa đơn hàng'}</button>}<button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> In</button></>}</div>
    </section></div>}
    <ConfirmDialog request={confirmRequest} onCancel={() => { confirmAction.current = null; setConfirmRequest(null); }} onConfirm={() => { const action = confirmAction.current; confirmAction.current = null; setConfirmRequest(null); if (action) void action(); }} />
    {selected && <article className="print-only" style={{ fontFamily: 'var(--font-family)', color: 'var(--print-text)', fontSize: 11 }}>
      <div style={{ textAlign: 'center', borderBottom: '1px dashed var(--print-border)', paddingBottom: 9, marginBottom: 8 }}><b style={{ fontSize: 15 }}>LAN DUY LINH</b><div>HÓA ĐƠN BÁN HÀNG</div><div>{formatDateTime(selected.created_at)}</div></div>
      <div>Mã đơn: {selected.order_no}</div><div>Khách hàng: {selected.customer_name}</div><div>Số điện thoại: {selected.customer_phone || '—'}</div><div style={{ overflowWrap: 'anywhere' }}>Địa chỉ: {selected.customer_address || '—'}</div><div>Bảng giá: {selected.price_list_name}</div>
      <table style={{ minWidth: 0, fontSize: 10, marginTop: 9 }}><thead><tr><th style={{ padding: '4px 1px' }}>Hàng hóa</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>SL</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Giá</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Tiền</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td style={{ padding: '5px 1px' }}>{item.product_name}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatQuantity(item.quantity)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(item.unit_price)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(item.line_total)}</td></tr>)}</tbody></table>
      <div style={{ borderTop: '1px dashed var(--print-border)', paddingTop: 7, marginTop: 7 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tổng tiền hàng</span><b>{formatVnd(selected.subtotal)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}><span>Giảm giá</span><b>{formatVnd(selected.discount)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginTop: 6 }}><b>THANH TOÁN</b><b>{formatVnd(selected.total)}</b></div></div><div style={{ textAlign: 'center', marginTop: 15 }}>Xin cảm ơn quý khách!</div>
    </article>}
  </>;
}
