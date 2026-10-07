'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Printer, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { createClient } from '@/lib/supabase/client';
import { formatQuantity, formatVnd } from '@/lib/format';
import { calculateTotals } from '@/lib/pricing';
import { CustomerPicker } from '@/components/customer-picker';
import { SearchInputField } from '@/components/search-input-field';
import { NumberInputField } from '@/components/number-input-field';
import { formatDateTime } from '@/lib/date';
import { AppSelect } from '@/components/app-select';
import { normalizeSearchText } from '@/lib/search';
import { useDebounce } from '@/lib/debounce';
import type { CartLine, PriceList, Product } from '@/lib/types';

type Receipt = { order_no: string; customer_name: string; customer_phone: string; customer_address: string; price_list_name: string; subtotal: number; discount: number; total: number; created_at: string; items: CartLine[] };

export function PointOfSale() {
  const supabase = createClient();
  const [products, setProducts] = useState<Product[]>([]);
  const [priceLists, setPriceLists] = useState<PriceList[]>([]);
  const [listId, setListId] = useState('');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [discount, setDiscount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const productSearchRef = useRef<HTMLInputElement>(null);
  const customerInputRef = useRef<HTMLInputElement>(null);
  const [activeProductIndex, setActiveProductIndex] = useState(0);

  const load = useCallback(async () => {
    let productError = '';
    const loadAllProducts = async () => {
      const all: Product[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from('products')
          .select('id,sku,name,unit,stock,is_active,product_prices(price,price_list_id)')
          .eq('is_active', true).order('name').range(offset, offset + 499);
        if (error) { productError = error.message; return all; }
        const batch = (data ?? []) as unknown as Product[];
        all.push(...batch);
        if (batch.length < 500) return all;
      }
    };
    const [nextProducts, listResult] = await Promise.all([
      loadAllProducts(),
      supabase.from('price_lists').select('id,name,is_default,is_active').eq('is_active', true).order('name'),
    ]);
    if (productError || listResult.error) { setNotice('Không tải được hàng hóa hoặc bảng giá. Kiểm tra kết nối Supabase và quyền tài khoản.'); return null; }
    const nextLists = (listResult.data ?? []) as PriceList[];
    setProducts(nextProducts); setPriceLists(nextLists);
    setListId((current) => current || nextLists.find((item) => item.is_default)?.id || nextLists[0]?.id || '');
    return nextProducts;
  }, [supabase]);

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const filtered = useMemo(() => {
    const normalized = normalizeSearchText(debouncedQuery);
    if (!normalized) return [];
    return products.filter((item) => normalizeSearchText(item.name).includes(normalized) || normalizeSearchText(item.sku).includes(normalized)).slice(0, 8);
  }, [products, debouncedQuery]);
  const rawSubtotal = cart.reduce((sum, item) => sum + Math.round(item.price * item.quantity), 0);
  const validDiscount = Math.max(0, Math.min(rawSubtotal, Math.round(Number(discount) || 0)));
  const { subtotal, total } = calculateTotals(cart, validDiscount);
  const totalQuantity = cart.reduce((sum, line) => sum + line.quantity, 0);

  function addProduct(product: Product) {
    const price = product.product_prices?.find((item) => item.price_list_id === listId)?.price;
    if (price === undefined) { setNotice('"' + product.name + '" chưa được thiết lập giá trong bảng giá đã chọn.'); return; }
    setCart((current) => {
      const present = current.find((line) => line.product.id === product.id);
      return present ? current.map((line) => line.product.id === product.id ? { ...line, quantity: Math.round((line.quantity + 1) * 1000) / 1000 } : line)
        : [...current, { product, quantity: 1, price }];
    });
    setQuery(''); setNotice(''); setRetryKey(null);
  }
  function setQuantity(id: string, quantity: number) {
    const next = Math.round(quantity * 1000) / 1000;
    setCart((current) => next <= 0 ? current.filter((line) => line.product.id !== id) : current.map((line) => line.product.id === id ? { ...line, quantity: next } : line));
    setRetryKey(null);
  }
  function changeList(id: string) {
    setListId(id);
    setCart((current) => current.map((line) => ({ ...line, price: line.product.product_prices?.find((item) => item.price_list_id === id)?.price ?? 0 })));
    setRetryKey(null);
  }
  const draft: Receipt = { order_no: 'TẠM TÍNH', customer_name: customer.trim() || 'Khách lẻ', customer_phone: customerPhone.trim(), customer_address: customerAddress.trim(), price_list_name: priceLists.find((item) => item.id === listId)?.name || '', subtotal, discount: validDiscount, total, created_at: formatDateTime(new Date()), items: cart };

  async function pay() {
    if (cart.length === 0 || busy) return;
    if (Number(discount) < 0 || Number(discount) > subtotal) { setNotice('Giảm giá phải từ 0 đến tổng tiền hàng.'); return; }
    if (cart.some((line) => !Number.isFinite(line.quantity) || line.quantity <= 0 || line.quantity > 100000000)) { setNotice('Số lượng không hợp lệ.'); return; }
    setBusy(true); setNotice('');
    const attemptKey = retryKey || crypto.randomUUID(); setRetryKey(attemptKey);
    const expected: Receipt = { ...draft, order_no: '', created_at: formatDateTime(new Date()) };
    const { data, error } = await supabase.rpc('checkout_order', {
      p_idempotency_key: attemptKey, p_price_list_id: listId, p_customer_name: customer,
      p_discount: validDiscount, p_customer_phone: customerPhone, p_customer_address: customerAddress,
      p_lines: cart.map((line) => ({ product_id: line.product.id, quantity: line.quantity, expected_price: line.price })),
    });
    setBusy(false);
    if (error) {
      const stale = /giá.*thay đổi/i.test(error.message);
      setNotice(stale ? error.message + '. Giá đã được tải mới; vui lòng kiểm tra lại rồi thanh toán.' : error.message.replace(/^Error: /, ''));
      if (stale) {
        setRetryKey(null);
        const fresh = await load();
        if (fresh) setCart((current) => current.map((line) => { const product = fresh.find((item) => item.id === line.product.id); return product ? { ...line, product, price: product.product_prices?.find((item) => item.price_list_id === listId)?.price ?? 0 } : line; }));
      }
      return;
    }
    const result = data as { order_no: string; total: number };
    setReceipt({ ...expected, order_no: result.order_no, total: Number(result.total) });
    setCart([]); setCustomer(''); setCustomerPhone(''); setCustomerAddress(''); setDiscount(0); setRetryKey(null);
    toast.success('Thanh toán thành công · ' + result.order_no);
    window.setTimeout(() => window.print(), 300);
    await load();
  }

  const payRef = useRef(pay);
  useEffect(() => {
    payRef.current = pay;
  }, [pay]);
  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if (event.key === 'F3') {
        event.preventDefault();
        productSearchRef.current?.focus();
      } else if (event.key === 'F4') {
        event.preventDefault();
        customerInputRef.current?.focus();
      } else if (event.key === 'F9') {
        event.preventDefault();
        void payRef.current();
      }
    }
    window.addEventListener('keydown', onShortcut, true);
    return () => window.removeEventListener('keydown', onShortcut, true);
  }, []);

  return <>
    <div className="pos-screen no-print">
      <section className="pos-left">
        <div className="pos-searchbar card">
          <SearchInputField ref={productSearchRef} autoFocus aria-keyshortcuts="F3" placeholder="Nhập tên hoặc mã hàng hóa · F3" value={query} onChange={(value) => { setQuery(value); setActiveProductIndex(0); }} onClear={() => { setQuery(''); setActiveProductIndex(0); }} onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && filtered.length) { e.preventDefault(); setActiveProductIndex((index) => (index + 1) % filtered.length); }
            if (e.key === 'ArrowUp' && filtered.length) { e.preventDefault(); setActiveProductIndex((index) => (index - 1 + filtered.length) % filtered.length); }
            if (e.key === 'Enter' && debouncedQuery === query && filtered[activeProductIndex]) { e.preventDefault(); addProduct(filtered[activeProductIndex]); }
            if (e.key === 'Escape') setQuery('');
          }} />
        </div>
        {query && <div className="card" style={{ padding: 5, display: 'grid', gap: 2 }}>
          {filtered.length === 0 ? <div className="muted" style={{ padding: 12, fontSize: 13 }}>Không tìm thấy hàng phù hợp.</div> : filtered.map((product, index) => {
            const price = product.product_prices?.find((item) => item.price_list_id === listId)?.price;
            return <button key={product.id} className={'btn btn-quiet' + (index === activeProductIndex ? ' search-option-active' : '')} aria-selected={index === activeProductIndex} style={{ display: 'flex', justifyContent: 'space-between', minHeight: 44, textAlign: 'left' }} onMouseEnter={() => setActiveProductIndex(index)} onClick={() => addProduct(product)}>
              <span><b>{product.name}</b><span className="muted" style={{ marginLeft: 9 }}>{product.sku}</span></span><span>{price === undefined ? 'Chưa có giá' : formatVnd(price)}</span>
            </button>;
          })}
        </div>}
        <div className="pos-lines" onDragOver={(event) => event.preventDefault()}>
          {cart.length === 0 ? <div className="muted" style={{ textAlign: 'center', paddingTop: 72 }}>Tìm hàng hóa để bắt đầu đơn hàng</div> : cart.map((line, index) => <div className="card pos-line" key={line.product.id} draggable onDragStart={(event) => { event.dataTransfer.setData('text/pos-product-id', line.product.id); event.dataTransfer.effectAllowed = 'move'; }} onDrop={(event) => { event.preventDefault(); const source = event.dataTransfer.getData('text/pos-product-id'); if (!source || source === line.product.id) return; setCart((current) => { const next = [...current]; const from = next.findIndex((item) => item.product.id === source); const to = next.findIndex((item) => item.product.id === line.product.id); if (from < 0 || to < 0) return current; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); return next; }); }}>
            <span className="muted">{index + 1}</span>
            <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{line.product.name}</div><div className="muted" style={{ fontSize: 11, marginTop: 5 }}>{line.product.sku} · Tồn {formatQuantity(line.product.stock)} {line.product.unit}</div></div>
            <span className="line-price" style={{ textAlign: 'right' }}>{formatVnd(line.price)}</span>
            <div className="qty-control"><button className="btn btn-secondary" style={{ padding: 0, width: 27, minHeight: 29 }} aria-label="Giảm số lượng" onClick={() => setQuantity(line.product.id, line.quantity - 1)}><Minus size={13} /></button><NumberInputField className="field" ariaLabel={'Số lượng ' + line.product.name} step={0.001} min={0.001} value={line.quantity} onChange={(value) => setQuantity(line.product.id, Number(value))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); const inputs = [...document.querySelectorAll<HTMLInputElement>('.pos-line .qty-control input')]; inputs[index + 1]?.focus(); } }} /><button className="btn btn-secondary" style={{ padding: 0, width: 27, minHeight: 29 }} aria-label="Tăng số lượng" onClick={() => setQuantity(line.product.id, line.quantity + 1)}><Plus size={13} /></button></div>
            <b className="line-subtotal" style={{ textAlign: 'right' }}>{formatVnd(line.price * line.quantity)}</b>
            <button className="btn btn-danger pos-remove" title="Xóa sản phẩm" aria-label={'Xóa ' + line.product.name} onClick={() => setQuantity(line.product.id, 0)}><Trash2 size={18} /></button>
          </div>)}
        </div>
        <div className="card pos-bottom"><span>Đơn hàng bán lẻ</span><span style={{ marginLeft: 'auto' }}>{cart.length} dòng · {formatQuantity(totalQuantity)} sản phẩm</span></div>
      </section>
      <aside className="pos-panel">
        <div className="pos-panel-top"><span className="muted" style={{ fontSize: 12 }}>HÓA ĐƠN MỚI</span><span className="badge">{cart.length} dòng</span></div>
        <CustomerPicker inputRef={customerInputRef} value={{ name: customer, phone: customerPhone, address: customerAddress }} disabled={busy} onChange={(value) => { setCustomer(value.name); setCustomerPhone(value.phone); setCustomerAddress(value.address); setRetryKey(null); }} />
        <div className="form-label"><label htmlFor="pos-price-list">Bảng giá</label><AppSelect id="pos-price-list" ariaLabel="Bảng giá" value={listId} isDisabled={!priceLists.length} options={priceLists.map((item) => ({ value: item.id, label: item.name + (item.is_default ? ' · Mặc định' : '') }))} onChange={changeList} /></div>
        {!listId && <div className="alert" style={{ marginTop: 10 }}>Chưa có bảng giá đang hoạt động. Hãy tạo bảng giá trong phần quản lý.</div>}
        <div className="pos-summary">
          <div className="summary-row"><span>Tổng tiền hàng</span><b>{formatVnd(subtotal)}</b></div>
          <div className="summary-row"><label htmlFor="discount">Giảm giá (VNĐ)</label><NumberInputField id="discount" style={{ width: 150, textAlign: 'right' }} min={0} step={1000} value={discount} onChange={(value) => { setDiscount(Number(value)); setRetryKey(null); }} /></div>
          <div className="summary-row" style={{ fontWeight: 700 }}><span>Khách cần trả</span><strong className="summary-total">{formatVnd(total)}</strong></div>
        </div>
        {cart.some((line) => line.quantity > line.product.stock) && <div className="notice" style={{ marginTop: 13 }}>Có sản phẩm vượt tồn kho. Đơn vẫn có thể thanh toán và tồn sẽ âm.</div>}
        {notice && <div className="alert" style={{ marginTop: 13 }}>{notice}</div>}
        <div className="pos-actions">
          <button className="btn-print" disabled={!cart.length} onClick={() => window.print()}><Printer size={16} style={{ verticalAlign: 'middle', marginRight: 5 }} /> IN</button>
          <button className="btn-pay" aria-keyshortcuts="F9" title="Thanh toán và tự in hóa đơn · F9" disabled={!cart.length || busy || !listId} onClick={pay}>{busy ? 'ĐANG LƯU…' : 'THANH TOÁN'}</button>
        </div>
      </aside>
    </div>

    <ReceiptPrint receipt={receipt || draft} />
    {receipt && <div className="modal-backdrop no-print"><div className="modal card" style={{ width: 390, textAlign: 'center' }}>
      <div className="badge badge-green" style={{ margin: '2px auto 14px' }}>Đã thanh toán</div>
      <h2 style={{ margin: '0 0 5px' }}>Đơn hàng {receipt.order_no}</h2><p className="muted" style={{ margin: '0 0 18px', fontSize: 13 }}>Tổng tiền {formatVnd(receipt.total)}</p>
      <div className="form-actions" style={{ justifyContent: 'center' }}><button className="btn btn-secondary" onClick={() => setReceipt(null)}>Đóng</button><button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> In hóa đơn</button></div>
    </div></div>}
  </>;
}

function ReceiptPrint({ receipt }: { receipt: Receipt }) {
  return <article className="print-only" style={{ fontFamily: 'var(--font-family)', color: 'var(--print-text)', fontSize: 11 }}>
    <div style={{ textAlign: 'center', borderBottom: '1px dashed var(--print-border)', paddingBottom: 9, marginBottom: 8 }}><b style={{ fontSize: 15 }}>LAN DUY LINH</b><div>HÓA ĐƠN BÁN HÀNG</div><div>{receipt.created_at}</div></div>
    <div>Mã đơn: {receipt.order_no}</div><div>Khách hàng: {receipt.customer_name}</div><div>Số điện thoại: {receipt.customer_phone || '—'}</div><div>Địa chỉ: {receipt.customer_address || '—'}</div><div>Bảng giá: {receipt.price_list_name}</div>
    <table style={{ minWidth: 0, fontSize: 10, marginTop: 9 }}><thead><tr><th style={{ padding: '4px 1px' }}>Hàng hóa</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>SL</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Giá</th><th style={{ padding: '4px 1px', textAlign: 'right' }}>Tiền</th></tr></thead>
      <tbody>{receipt.items.map((line) => <tr key={line.product.id}><td style={{ padding: '5px 1px' }}>{line.product.name}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatQuantity(line.quantity)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(line.price)}</td><td style={{ padding: '5px 1px', textAlign: 'right' }}>{formatVnd(line.price * line.quantity)}</td></tr>)}</tbody></table>
    <div style={{ borderTop: '1px dashed var(--print-border)', paddingTop: 7, marginTop: 7 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tổng tiền hàng</span><b>{formatVnd(receipt.subtotal)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}><span>Giảm giá</span><b>{formatVnd(receipt.discount)}</b></div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginTop: 6 }}><b>THANH TOÁN</b><b>{formatVnd(receipt.total)}</b></div></div>
    <div style={{ textAlign: 'center', marginTop: 15 }}>Xin cảm ơn quý khách!</div>
  </article>;
}
