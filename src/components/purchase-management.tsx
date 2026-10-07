'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'react-toastify';
import { AppSelect } from '@/components/app-select';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';
import { DataTable } from '@/components/data-table';
import { SearchInputField } from '@/components/search-input-field';
import { NumberInputField } from '@/components/number-input-field';
import { formatDateTime } from '@/lib/date';
import { usePreference } from '@/lib/preferences';
import { LoadingSkeleton } from '@/components/loading-skeleton';

type PurchaseProduct = { id: string; sku: string; name: string; unit: string; stock: number };
type PurchaseOrder = { id: string; purchase_no: string; purchased_at: string; received_at: string | null; status: 'pending' | 'received'; total: number };
type PurchaseLine = { id: string; product_id: string; quantity: string; unit_cost: string };
type PurchaseItem = { id: string; sku: string; product_name: string; unit: string; quantity: number; unit_cost: number; line_total: number };

function localDateTimeValue() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function PurchaseManagement() {
  const supabase = createClient();
  const [products, setProducts] = useState<PurchaseProduct[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [purchasedAt, setPurchasedAt] = useState(localDateTimeValue());
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [selectedItems, setSelectedItems] = useState<PurchaseItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = usePreference('purchases.search', '');
  const [statusFilter, setStatusFilter] = usePreference<'all' | 'pending' | 'received'>('purchases.status', 'all');

  const load = useCallback(async () => {
    setLoading(true);
    const [productResult, orderResult] = await Promise.all([
      supabase.from('products').select('id,sku,name,unit,stock').eq('is_active', true).order('name').limit(1000),
      supabase.from('purchase_orders').select('id,purchase_no,purchased_at,received_at,status,total').order('purchased_at', { ascending: false }).limit(200),
    ]);
    if (productResult.error) setError(productResult.error.message);
    else setProducts((productResult.data || []) as PurchaseProduct[]);
    if (orderResult.error) setError(orderResult.error.message);
    else setOrders((orderResult.data || []) as PurchaseOrder[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  const total = useMemo(() => lines.reduce((sum, line) => {
    const quantity = Number(line.quantity) || 0;
    const unitCost = Number(line.unit_cost) || 0;
    return sum + Math.round(quantity * unitCost);
  }, 0), [lines]);
  const visibleOrders = useMemo(() => orders.filter((order) => (statusFilter === 'all' || order.status === statusFilter) && order.purchase_no.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [orders, query, statusFilter]);

  function startCreate() {
    setError(''); setLines([]); setPurchasedAt(localDateTimeValue()); setRetryKey(crypto.randomUUID()); setCreateOpen(true);
  }

  function addLine() {
    const usedIds = new Set(lines.map((line) => line.product_id).filter(Boolean));
    const nextProduct = products.find((product) => !usedIds.has(product.id));
    setLines((current) => [...current, { id: crypto.randomUUID(), product_id: nextProduct?.id || '', quantity: '1', unit_cost: '0' }]);
    setRetryKey(crypto.randomUUID());
  }

  function updateLine(id: string, updates: Partial<PurchaseLine>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...updates } : line));
    setRetryKey(crypto.randomUUID());
  }

  async function savePurchase(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!lines.length || lines.some((line) => !line.product_id || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0 || !Number.isFinite(Number(line.unit_cost)) || Number(line.unit_cost) < 0)) {
      setError('Vui lòng chọn hàng hóa, nhập số lượng lớn hơn 0 và giá nhập hợp lệ.');
      return;
    }
    setBusy(true); setError('');
    const { data, error: saveError } = await supabase.rpc('create_purchase_order', {
      p_idempotency_key: retryKey || crypto.randomUUID(),
      p_purchased_at: new Date(purchasedAt).toISOString(),
      p_lines: lines.map((line) => ({
        product_id: line.product_id,
        quantity: Number(line.quantity),
        unit_cost: Number(line.unit_cost),
      })),
    });
    setBusy(false);
    if (saveError) { setError(saveError.message); toast.error('Không tạo được đơn nhập hàng.'); return; }
    setCreateOpen(false); setLines([]); setRetryKey(null);
    toast.success('Đã tạo đơn nhập ' + data.purchase_no + ' · Đang đợi duyệt.');
    await load();
  }

  async function openOrder(order: PurchaseOrder) {
    setSelectedOrder(order); setSelectedItems([]); setError('');
    const { data, error: itemsError } = await supabase.from('purchase_order_items')
      .select('id,sku,product_name,unit,quantity,unit_cost,line_total')
      .eq('purchase_order_id', order.id);
    if (itemsError) setError(itemsError.message);
    else setSelectedItems((data || []) as PurchaseItem[]);
  }

  async function receive(order: PurchaseOrder) {
    if (busy || order.status !== 'pending') return;
    if (!window.confirm('Duyệt đơn ' + order.purchase_no + '? Số lượng hàng sẽ được cộng vào tồn kho.')) return;
    setBusy(true); setError('');
    const { error: receiveError } = await supabase.rpc('receive_purchase_order', { p_purchase_order_id: order.id });
    setBusy(false);
    if (receiveError) { setError(receiveError.message); toast.error('Không duyệt được đơn nhập hàng.'); return; }
    setSelectedOrder(null); setSelectedItems([]);
    toast.success('Đã nhập kho thành công. Nhật ký tồn kho đã được cập nhật.');
    await load();
  }

  return <>
    <div className="page-heading"><div><h1>Nhập hàng</h1><p>Tạo đơn nhập nhiều mặt hàng, sau đó duyệt để cộng hàng vào kho.</p></div><button className="btn btn-primary" onClick={startCreate}><Plus size={16} /> Tạo đơn nhập</button></div>
    {error && !createOpen && !selectedOrder && <div className="alert" style={{ marginBottom: 12 }} role="alert">{error}</div>}
    <div className="orders-workspace"><aside className="product-filters card"><label className="filter-label">Tìm và lọc đơn nhập</label><SearchInputField aria-label="Tìm mã đơn nhập" placeholder="Mã đơn nhập" value={query} onChange={setQuery} onClear={() => setQuery('')} /><label className="form-label">Trạng thái<select className="field" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">Tất cả</option><option value="pending">Đợi duyệt</option><option value="received">Đã nhập hàng</option></select></label></aside>{loading ? <LoadingSkeleton rows={6} /> : <section className="card table-wrap"><DataTable storageKey="purchases" rows={visibleOrders} rowKey={(order) => order.id} empty="Chưa có đơn nhập hàng phù hợp." columns={[
      { key: 'purchase_no', label: 'Mã đơn nhập', value: (order) => order.purchase_no, render: (order) => <strong>{order.purchase_no}</strong> },
      { key: 'purchased_at', label: 'Thời gian', value: (order) => order.purchased_at, render: (order) => formatDateTime(order.purchased_at) },
      { key: 'total', label: 'Tổng tiền nhập', value: (order) => Number(order.total), render: (order) => formatVnd(Number(order.total)) },
      { key: 'status', label: 'Trạng thái', value: (order) => order.status, render: (order) => <span className={'badge ' + (order.status === 'received' ? 'badge-green' : 'badge-amber')}>{order.status === 'received' ? 'Đã nhập hàng' : 'Đợi duyệt'}</span> },
      { key: 'actions', label: 'Thao tác', hideable: false, render: (order: PurchaseOrder) => <><button className="btn btn-quiet" title="Xem hàng hóa" onClick={() => void openOrder(order)}><ChevronDown size={16} /></button>{order.status === 'pending' && <button className="btn btn-quiet" title="Duyệt và nhập kho" disabled={busy} onClick={() => void receive(order)}><Check size={16} /></button>}</> },
    ]} /></section>}</div>

    {createOpen && <div className="modal-backdrop"><form className="modal card" onSubmit={savePurchase} role="dialog" aria-modal="true" aria-label="Tạo đơn nhập hàng">
      <div className="modal-title"><h2>Tạo đơn nhập hàng</h2><button type="button" className="btn btn-quiet" onClick={() => setCreateOpen(false)}><X size={18} /></button></div>
      <label className="form-label">Thời gian nhập<input className="field" type="datetime-local" value={purchasedAt} onChange={(event) => { setPurchasedAt(event.target.value); setRetryKey(crypto.randomUUID()); }} required /></label>
      <div className="form-label" style={{ margin: '15px 0 8px' }}>Hàng hóa</div>
      <div className="purchase-lines">{lines.map((line) => <div className="purchase-line" key={line.id}>
        <div className="form-label"><label>Hàng hóa</label><AppSelect ariaLabel="Chọn hàng hóa nhập" value={line.product_id} options={products.filter((product) => product.id === line.product_id || !lines.some((other) => other.id !== line.id && other.product_id === product.id)).map((product) => ({ value: product.id, label: product.name + ' · ' + product.sku + ' · Tồn ' + formatQuantity(product.stock) }))} onChange={(product_id) => updateLine(line.id, { product_id })} isSearchable /></div>
        <label className="form-label">Số lượng<NumberInputField min={0.001} step={0.001} value={line.quantity} onChange={(quantity) => updateLine(line.id, { quantity })} /></label>
        <label className="form-label">Giá nhập / đơn vị<NumberInputField min={0} step={1} value={line.unit_cost} onChange={(unit_cost) => updateLine(line.id, { unit_cost })} /></label>
        <button type="button" className="btn btn-quiet" aria-label="Xóa hàng hóa khỏi đơn nhập" onClick={() => { setLines((current) => current.filter((item) => item.id !== line.id)); setRetryKey(crypto.randomUUID()); }}><Trash2 size={16} /></button>
      </div>)}</div>
      <button type="button" className="btn btn-secondary" style={{ marginTop: 10 }} disabled={lines.length >= products.length} onClick={addLine}><Plus size={15} /> Thêm hàng hóa</button>
      <div className="purchase-summary"><span>Tổng tiền nhập</span><b>{formatVnd(total)}</b></div>
      <div className="muted" style={{ fontSize: 12, marginTop: 9 }}>Đơn mới ở trạng thái đợi duyệt và chưa làm thay đổi tồn kho.</div>
      {error && <div className="alert" style={{ marginTop: 12 }} role="alert">{error}</div>}
      <div className="form-actions"><button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Hủy</button><button className="btn btn-primary" disabled={busy || !lines.length}>{busy ? 'Đang lưu…' : 'Tạo đơn nhập'}</button></div>
    </form></div>}

    {selectedOrder && <div className="modal-backdrop"><section className="modal card" role="dialog" aria-modal="true" aria-label={'Chi tiết ' + selectedOrder.purchase_no}>
      <div className="modal-title"><div><h2>{selectedOrder.purchase_no}</h2><div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{formatDateTime(selectedOrder.purchased_at)} · {selectedOrder.status === 'received' ? 'Đã nhập hàng' : 'Đợi duyệt'}</div></div><button className="btn btn-quiet" onClick={() => { setSelectedOrder(null); setError(''); }}><X size={18} /></button></div>
      <div className="table-wrap"><table style={{ minWidth: 480 }}><thead><tr><th>Hàng hóa</th><th>Số lượng</th><th>Giá nhập</th><th>Thành tiền</th></tr></thead><tbody>
        {selectedItems.map((item) => <tr key={item.id}><td>{item.product_name}<div className="muted" style={{ fontSize: 11 }}>{item.sku}</div></td><td>{formatQuantity(Number(item.quantity))} {item.unit}</td><td>{formatVnd(Number(item.unit_cost))}</td><td>{formatVnd(Number(item.line_total))}</td></tr>)}
        {!selectedItems.length && <tr><td colSpan={4} className="muted" style={{ textAlign: 'center' }}>Đơn này chưa có hàng hóa.</td></tr>}
      </tbody></table></div>
      {error && <div className="alert" style={{ marginTop: 12 }} role="alert">{error}</div>}
      <div className="form-actions"><button className="btn btn-secondary" onClick={() => setSelectedOrder(null)}>Đóng</button>{selectedOrder.status === 'pending' && <button className="btn btn-primary" disabled={busy} onClick={() => void receive(selectedOrder)}>{busy ? 'Đang duyệt…' : 'Duyệt và nhập kho'}</button>}</div>
    </section></div>}
  </>;
}
