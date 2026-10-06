'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';
import { productCost } from '@/lib/products';
import type { PriceList, Product } from '@/lib/types';

type Draft = { id?: string; name: string; unit: string; stock: string; cost: string; prices: Record<string, string> };
const emptyDraft = (lists: PriceList[]): Draft => ({ name: '', unit: 'cái', stock: '0', cost: '0', prices: Object.fromEntries(lists.map((item) => [item.id, '0'])) });

export function ProductManagement({ canCreate, canUpdate, canViewCost, canArchive }: { canCreate: boolean; canUpdate: boolean; canViewCost: boolean; canArchive: boolean }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Product[]>([]);
  const [lists, setLists] = useState<PriceList[]>([]);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams(window.location.search);
    const initialPage = Math.max(1, Number(params.get('page')) || 1);
    const initialSize = [20, 50, 100].includes(Number(params.get('size'))) ? Number(params.get('size')) : 20;
    const initialSearch = params.get('q') || '';
    setPage(initialPage); setSize(initialSize); setSearch(initialSearch);
    const [productsResult, listsResult] = await Promise.all([
      supabase.from('products').select('id,sku,name,unit,stock,is_active,product_prices(price,price_list_id)' + (canViewCost ? ',product_costs(cost)' : ''), { count: 'exact' })
        .eq('is_active', true).order('name').range((initialPage - 1) * initialSize, initialPage * initialSize - 1)
        .ilike('name', '%' + initialSearch.replace(/[%_]/g, '') + '%'),
      supabase.from('price_lists').select('id,name,is_default,is_active').eq('is_active', true).order('name'),
    ]);
    if (!productsResult.error) { setRows((productsResult.data ?? []) as unknown as Product[]); setTotal(productsResult.count || 0); }
    if (!listsResult.error) setLists((listsResult.data ?? []) as PriceList[]);
  }, [canViewCost, supabase]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  function updateUrl(nextPage: number, nextSize = size, nextSearch = search) {
    setPage(nextPage); setSize(nextSize); setSearch(nextSearch);
    const params = new URLSearchParams(); if (nextPage > 1) params.set('page', String(nextPage)); if (nextSize !== 20) params.set('size', String(nextSize)); if (nextSearch) params.set('q', nextSearch);
    window.history.replaceState(null, '', '/management/products' + (params.size ? '?' + params.toString() : ''));
    window.setTimeout(() => { void load(); }, 0);
  }
  function startEdit(product?: Product) {
    if (!product) { setDraft(emptyDraft(lists)); return; }
    const prices = Object.fromEntries(lists.map((list) => [list.id, String(product.product_prices?.find((item) => item.price_list_id === list.id)?.price ?? 0)]));
    setDraft({ id: product.id, name: product.name, unit: product.unit, stock: String(product.stock), cost: String(productCost(product)), prices });
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (!draft) return;
    setBusy(true); setError('');
    try {
      if (!draft.name.trim()) throw new Error('Vui lòng nhập tên hàng hóa.');
      const stock = Number(draft.stock); const cost = Number(draft.cost);
      if (!Number.isFinite(stock) || !Number.isFinite(cost) || stock < -999999999 || cost < 0) throw new Error('Số tồn hoặc giá vốn không hợp lệ.');
      let productId = draft.id;
      if (productId) {
        const { error: updateError } = await supabase.from('products').update({ name: draft.name.trim(), unit: draft.unit.trim() || 'cái', stock }).eq('id', productId);
        if (updateError) throw updateError;
      } else {
        if (!canCreate) throw new Error('Tài khoản không có quyền tạo hàng hóa.');
        const { data, error: insertError } = await supabase.from('products').insert({ name: draft.name.trim(), unit: draft.unit.trim() || 'cái', stock }).select('id').single();
        if (insertError) throw insertError; productId = data.id;
        setDraft({ ...draft, id: productId });
      }
      for (const list of lists) {
        const price = Number(draft.prices[list.id] || 0);
        if (!Number.isFinite(price) || price < 0) throw new Error('Giá trong bảng "' + list.name + '" không hợp lệ.');
        const { error: priceError } = await supabase.from('product_prices').upsert({ product_id: productId, price_list_id: list.id, price }, { onConflict: 'product_id,price_list_id' });
        if (priceError) throw priceError;
      }
      if (canViewCost) {
        const { error: costError } = await supabase.from('product_costs').upsert({ product_id: productId, cost }, { onConflict: 'product_id' });
        if (costError) throw costError;
      }
      setDraft(null); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Không lưu được hàng hóa.'); }
    setBusy(false);
  }
  async function archive(product: Product) {
    if (!window.confirm('Ngừng kinh doanh "' + product.name + '"? Lịch sử đơn hàng sẽ được giữ nguyên.')) return;
    const { error: updateError } = await supabase.rpc('archive_product', { p_product_id: product.id });
    if (updateError) setError(updateError.message); else await load();
  }

  return <>
    <div className="page-heading"><div><h1>Hàng hóa</h1><p>Quản lý sản phẩm, tồn kho và giá bán theo bảng giá.</p></div>{canCreate && <button className="btn btn-primary" onClick={() => startEdit()}><Plus size={16} /> Thêm hàng hóa</button>}</div>
    <div className="toolbar"><label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}><Search size={16} className="muted" /><input className="field" style={{ width: '100%' }} placeholder="Tìm theo tên hàng hóa" value={search} onChange={(e) => updateUrl(1, size, e.target.value)} /></label><span className="muted" style={{ fontSize: 12 }}>{total} mặt hàng</span></div>
    {error && !draft && <div className="alert" style={{ marginBottom: 12 }}>{error}</div>}
    <section className="card table-wrap"><table><thead><tr><th>Mã hàng</th><th>Tên hàng</th><th>Đơn vị</th><th>Tồn kho</th>{lists.map((list) => <th key={list.id}>{list.name}</th>)}{canViewCost && <th>Giá vốn</th>}<th></th></tr></thead>
      <tbody>{rows.map((product) => <tr key={product.id}><td className="muted">{product.sku}</td><td style={{ fontWeight: 600 }}>{product.name}</td><td>{product.unit}</td><td>{formatQuantity(product.stock)}</td>{lists.map((list) => <td key={list.id}>{formatVnd(product.product_prices?.find((item) => item.price_list_id === list.id)?.price ?? 0)}</td>)}{canViewCost && <td>{formatVnd(productCost(product))}</td>}
        <td style={{ whiteSpace: 'nowrap' }}>{canUpdate && <button className="btn btn-quiet" title="Chỉnh sửa" onClick={() => startEdit(product)}><Pencil size={15} /></button>}{canArchive && <button className="btn btn-quiet" title="Ngừng kinh doanh" onClick={() => archive(product)}><X size={16} /></button>}</td></tr>)}
      {rows.length === 0 && <tr><td colSpan={Math.max(6, 5 + lists.length + (canViewCost ? 1 : 0))} className="muted" style={{ textAlign: 'center', padding: 36 }}>Chưa có hàng hóa phù hợp.</td></tr>}</tbody></table>
      <div className="pagination"><div>Trang {page} · {total} kết quả</div><div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><select className="field" style={{ height: 32 }} value={size} onChange={(e) => updateUrl(1, Number(e.target.value))}><option value={20}>20 / trang</option><option value={50}>50 / trang</option><option value={100}>100 / trang</option></select><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page <= 1} onClick={() => updateUrl(page - 1)}><ChevronLeft size={15} /></button><button className="btn btn-secondary" style={{ minHeight: 32, padding: '0 8px' }} disabled={page * size >= total} onClick={() => updateUrl(page + 1)}><ChevronRight size={15} /></button></div></div>
    </section>
    {draft && <div className="modal-backdrop"><section className="modal card"><div className="modal-title"><h2>{draft.id ? 'Chỉnh sửa hàng hóa' : 'Thêm hàng hóa'}</h2><button className="btn btn-quiet" onClick={() => { setDraft(null); setError(''); }}><X size={18} /></button></div>
      <form onSubmit={save}><div className="modal-form"><label className="form-label span-2">Tên hàng hóa<input className="field" required autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <label className="form-label">Đơn vị tính<input className="field" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="cái, kg, lít…" /></label>
        <label className="form-label">Tồn kho<input className="field" type="number" step="0.001" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /></label>
        {canViewCost && <label className="form-label span-2">Giá vốn (VNĐ)<input className="field" type="number" min="0" step="1" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} /></label>}
        {lists.map((list) => <label className="form-label" key={list.id}>{list.name} (VNĐ)<input className="field" type="number" min="0" step="1" value={draft.prices[list.id] ?? '0'} onChange={(e) => setDraft({ ...draft, prices: { ...draft.prices, [list.id]: e.target.value } })} /></label>)}
      </div>{error && <div className="alert" style={{ marginTop: 14 }}>{error}</div>}<div className="form-actions"><button type="button" className="btn btn-secondary" onClick={() => setDraft(null)}>Hủy</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu hàng hóa'}</button></div></form>
    </section></div>}
  </>;
}
