"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { AppButton } from "@/components/app-button";
import { AppInput } from "@/components/app-input";
import { AppSelect } from "@/components/app-select";
import { ModalLayer } from "@/components/modal-layer";
import { NumberInputField } from "@/components/number-input-field";
import type { PosOrderValues } from "@/components/pos-order-tabs-context";
import { buildAssistantPricePreview } from "@/lib/assistant/price-preview";
import {
  ASSISTANT_PERCENT_CHANGE_MAX,
  ASSISTANT_ORDER_LINE_QUANTITY_MAX,
  ASSISTANT_PRICE_UPDATE_MAX_ROWS,
} from "@/lib/assistant/limits";
import type { AssistantAction } from "@/lib/assistant/types";
import { formatQuantity } from "@/lib/format";
import type { PriceOperation } from "@/lib/assistant/price";
import type { Customer } from "@/lib/customers";
import { hasSellableBundleItems } from "@/lib/product-bundles";
import type { PriceList, Product } from "@/lib/types";

const OPERATION_LABELS: Record<PriceOperation, string> = {
  increase_amount: "Tăng thêm số tiền",
  decrease_amount: "Giảm số tiền",
  increase_percent: "Tăng theo phần trăm",
  decrease_percent: "Giảm theo phần trăm",
  set_price: "Đặt thành giá mới",
  source_plus_amount: "Tính từ bảng giá nguồn + số tiền",
  source_minus_amount: "Tính từ bảng giá nguồn − số tiền",
};
const OPERATION_OPTIONS = Object.entries(OPERATION_LABELS).map(
  ([value, label]) => ({ value, label }),
);

function focusDialog(element: HTMLElement | null) {
  if (!element) return () => undefined;
  const previous =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  window.setTimeout(() => element.focus(), 0);
  return () => previous?.focus({ preventScroll: true });
}

function trapDialogFocus(
  event: React.KeyboardEvent<HTMLDivElement>,
  dialog: HTMLDivElement | null,
) {
  if (event.key !== "Tab" || !dialog) return;
  const elements = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(
    (element) =>
      !element.closest("[hidden]") &&
      element.getAttribute("aria-hidden") !== "true",
  );
  if (!elements.length) return;
  const first = elements[0];
  const last = elements[elements.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function AssistantPriceUpdateDialog({
  action,
  onClose,
  onApply,
}: {
  action: AssistantAction;
  onClose: () => void;
  onApply: (
    actionId: string,
    operation: string,
    value: number,
    sourcePriceListId: string | null,
    changes: Array<{
      product_id: string;
      price_list_id: string;
      expected_price: number | null;
      expected_source_price?: number | null;
    }>,
  ) => Promise<unknown>;
}) {
  const payload = action.payload as {
    operation?: PriceOperation;
    value?: number;
    product_query?: string;
    all_products?: boolean;
    category_id?: string | null;
    category_name?: string | null;
    target_price_list_ids?: string[];
    source_price_list_id?: string | null;
    select_matching_products?: boolean;
    products?: Product[];
    price_lists?: PriceList[];
    truncated?: boolean;
  };
  const products = useMemo(() => payload.products ?? [], [payload.products]);
  const priceLists = useMemo(
    () => payload.price_lists ?? [],
    [payload.price_lists],
  );
  const dialogRef = useRef<HTMLDivElement>(null);
  const [operation, setOperation] = useState<PriceOperation>(
    payload.operation && OPERATION_LABELS[payload.operation]
      ? payload.operation
      : "increase_amount",
  );
  const [value, setValue] = useState(String(payload.value ?? ""));
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(() => {
    if (
      payload.category_id ||
      payload.all_products ||
      payload.select_matching_products
    )
      return new Set(products.map((product) => product.id));
    const query = payload.product_query?.trim().toLocaleLowerCase("vi") ?? "";
    const exact = products.filter(
      (product) =>
        product.name.toLocaleLowerCase("vi") === query ||
        product.sku.toLocaleLowerCase("vi") === query,
    );
    return exact.length === 1 ? new Set([exact[0].id]) : new Set();
  });
  const [selectedPriceLists, setSelectedPriceLists] = useState<Set<string>>(
    () => new Set(payload.target_price_list_ids ?? []),
  );
  const [sourcePriceListId, setSourcePriceListId] = useState(
    payload.source_price_list_id ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => focusDialog(dialogRef.current), []);

  const numericValue = value.trim() ? Number(value) : Number.NaN;
  const percentageLimitExceeded =
    operation.endsWith("_percent") &&
    numericValue > ASSISTANT_PERCENT_CHANGE_MAX;
  const previewResult = buildAssistantPricePreview({
    products,
    priceLists,
    selectedProductIds: selectedProducts,
    selectedPriceListIds: selectedPriceLists,
    operation,
    value: numericValue,
    sourcePriceListId,
  });
  const preview = previewResult.rows;

  function toggleSelection(current: Set<string>, id: string) {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }

  async function apply() {
    setError("");
    if (selectedProducts.size < 1 || selectedPriceLists.size < 1) {
      setError("Chọn ít nhất một hàng hóa và một bảng giá.");
      return;
    }
    if (
      (operation === "source_plus_amount" ||
        operation === "source_minus_amount") &&
      !sourcePriceListId
    ) {
      setError("Chọn bảng giá nguồn để tính mức giá mới.");
      return;
    }
    if (percentageLimitExceeded) {
      setError("Tỷ lệ phần trăm không được vượt quá 1000.");
      return;
    }
    if (preview.length > ASSISTANT_PRICE_UPDATE_MAX_ROWS) {
      setError(
        "Mỗi lần cập nhật tối đa 100 mức giá. Bỏ bớt hàng hóa hoặc bảng giá.",
      );
      return;
    }
    if (!preview.length) {
      setError(
        "Giá sau cập nhật không hợp lệ. Kiểm tra lại chức năng và mức thay đổi.",
      );
      return;
    }
    setBusy(true);
    try {
      await onApply(
        action.id,
        operation,
        numericValue,
        operation === "source_plus_amount" ||
          operation === "source_minus_amount"
          ? sourcePriceListId
          : null,
        preview.map(
          ({
            product_id,
            price_list_id,
            expected_price,
            expected_source_price,
          }) => ({
            product_id,
            price_list_id,
            expected_price,
            expected_source_price,
          }),
        ),
      );
      onClose();
    } catch (applyError) {
      setError(
        applyError instanceof Error
          ? applyError.message
          : "Không áp dụng được cập nhật giá.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalLayer
      className="assistant-action-overlay"
      onEscape={busy ? undefined : onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="assistant-action-dialog assistant-price-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-price-title"
        tabIndex={-1}
        onKeyDown={(event) => trapDialogFocus(event, dialogRef.current)}
      >
        <header className="assistant-dialog-heading">
          <div>
            <h2 id="assistant-price-title">Cập nhật giá bán</h2>
            <p>
              {payload.category_name
                ? `Phạm vi category chính xác ${payload.category_name}. `
                : ""}
              Chọn hàng hóa và bảng giá, sau đó rà soát từng mức trước khi áp
              dụng.
            </p>
          </div>
          <AppButton
            variant="ghost"
            type="button"
            iconOnly
            aria-label="Đóng cửa sổ cập nhật giá"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </AppButton>
        </header>
        <div className="assistant-dialog-content">
          <div className="assistant-fields-grid">
            <label className="assistant-field">
              <span>Chức năng</span>
              <AppSelect
                id="assistant-price-operation"
                ariaLabel="Chức năng cập nhật giá"
                options={OPERATION_OPTIONS}
                value={operation}
                isDisabled={busy}
                showSearchIcon={false}
                onChange={(selected) =>
                  setOperation(selected as PriceOperation)
                }
              />
            </label>
            <label className="assistant-field">
              <span>
                {operation.includes("percent")
                  ? "Tỷ lệ phần trăm"
                  : "Mức giá (VND)"}
              </span>
              <AppInput
                type="number"
                min="0"
                max={operation.endsWith("_percent") ? 1000 : undefined}
                step="any"
                value={value}
                disabled={busy}
                onChange={(event) => setValue(event.target.value)}
              />
            </label>
            {(operation === "source_plus_amount" ||
              operation === "source_minus_amount") && (
              <label className="assistant-field">
                <span>Bảng giá nguồn</span>
                <AppSelect
                  id="assistant-source-price-list"
                  ariaLabel="Bảng giá nguồn"
                  options={priceLists.map((priceList) => ({
                    value: priceList.id,
                    label: priceList.name,
                  }))}
                  value={sourcePriceListId}
                  isDisabled={busy}
                  placeholder="Chọn bảng giá nguồn"
                  showSearchIcon={false}
                  onChange={setSourcePriceListId}
                />
              </label>
            )}
          </div>
          <section
            className="assistant-selection-group"
            aria-labelledby="assistant-product-selection-title"
          >
            <div className="assistant-selection-heading">
              <h3 id="assistant-product-selection-title">Hàng hóa</h3>
              <span>
                {selectedProducts.size} đã chọn · {products.length} gợi ý
              </span>
            </div>
            {payload.truncated && (
              <p className="assistant-inline-notice">
                Danh sách đang giới hạn 100 kết quả. Hãy thu hẹp từ khóa nếu cần
                tìm hàng hóa khác.
              </p>
            )}
            <div className="assistant-selection-list">
              {products.map((product) => (
                <label className="assistant-check-row" key={product.id}>
                  <AppInput
                    type="checkbox"
                    checked={selectedProducts.has(product.id)}
                    disabled={busy}
                    onChange={() =>
                      setSelectedProducts((current) =>
                        toggleSelection(current, product.id),
                      )
                    }
                  />
                  <span>
                    <strong>{product.name}</strong>
                    <small>
                      {product.sku} · {product.unit}
                    </small>
                  </span>
                </label>
              ))}
              {!products.length && (
                <p className="assistant-empty-inline">
                  Không có hàng hóa phù hợp.
                </p>
              )}
            </div>
          </section>
          <section
            className="assistant-selection-group"
            aria-labelledby="assistant-list-selection-title"
          >
            <div className="assistant-selection-heading">
              <h3 id="assistant-list-selection-title">Bảng giá</h3>
              <span>{selectedPriceLists.size} đã chọn</span>
            </div>
            <div className="assistant-price-list-options">
              {priceLists.map((priceList) => (
                <label className="assistant-check-row" key={priceList.id}>
                  <AppInput
                    type="checkbox"
                    checked={selectedPriceLists.has(priceList.id)}
                    disabled={busy}
                    onChange={() =>
                      setSelectedPriceLists((current) =>
                        toggleSelection(current, priceList.id),
                      )
                    }
                  />
                  <span>
                    <strong>{priceList.name}</strong>
                    {priceList.is_default && <small>Bảng giá mặc định</small>}
                  </span>
                </label>
              ))}
            </div>
          </section>
          <section
            className="assistant-preview-section"
            aria-label="Xem trước giá trước và sau cập nhật"
          >
            <div className="assistant-selection-heading">
              <h3>Xem trước thay đổi</h3>
              <span>{preview.length} mức giá</span>
            </div>
            {percentageLimitExceeded && (
              <p className="assistant-error" role="alert">
                Tỷ lệ phần trăm không được vượt quá 1000.
              </p>
            )}
            {previewResult.skippedMissingPriceCount > 0 && (
              <p className="assistant-inline-notice">
                Bỏ qua {previewResult.skippedMissingPriceCount} ô giá vì thiếu
                giá hiện tại hoặc giá nguồn. Các ô này không bị thay đổi.
              </p>
            )}
            {!preview.length ? (
              <p className="assistant-empty-inline">
                Chọn hàng hóa và bảng giá để xem giá trước và sau cập nhật.
              </p>
            ) : (
              <div className="assistant-preview-table-wrap">
                <table className="assistant-preview-table">
                  <thead>
                    <tr>
                      <th scope="col">Tên (bảng giá)</th>
                      <th scope="col">Giá ban đầu</th>
                      <th scope="col">Giá cập nhật</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((row) => (
                      <tr key={`${row.product_id}:${row.price_list_id}`}>
                        <td>
                          <strong>{row.product_name}</strong>
                          <small>{row.list_name}</small>
                        </td>
                        <td>
                          {row.expected_price === null
                            ? "Chưa thiết lập"
                            : formatVnd(row.expected_price)}
                        </td>
                        <td>
                          <strong>{formatVnd(row.next_price)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {error && (
            <p className="assistant-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="assistant-dialog-footer">
          <AppButton
            variant="secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Hủy
          </AppButton>
          <AppButton
            variant="primary"
            type="button"
            disabled={
              busy ||
              !preview.length ||
              preview.length > ASSISTANT_PRICE_UPDATE_MAX_ROWS
            }
            iconLeft={<Check size={16} />}
            onClick={() => void apply()}
          >
            {busy ? "Đang áp dụng…" : `Áp dụng ${preview.length || ""} mức giá`}
          </AppButton>
        </footer>
      </div>
    </ModalLayer>
  );
}

type OrderItemProposal = {
  search: string;
  quantity: number;
  candidates: Product[];
};

export function AssistantOrderDraftDialog({
  action,
  onClose,
  onCreateDraft,
}: {
  action: AssistantAction;
  onClose: () => void;
  onCreateDraft: (
    action: AssistantAction,
    values: PosOrderValues,
  ) => Promise<unknown>;
}) {
  const payload = action.payload as {
    customer_query?: string;
    customers?: Customer[];
    items?: OrderItemProposal[];
    missing_items?: string[];
    price_lists?: PriceList[];
    note?: string;
  };
  const items = useMemo(() => payload.items ?? [], [payload.items]);
  const missingItems = useMemo(
    () => payload.missing_items ?? [],
    [payload.missing_items],
  );
  const priceLists = useMemo(
    () => payload.price_lists ?? [],
    [payload.price_lists],
  );
  const customers = useMemo(() => payload.customers ?? [], [payload.customers]);
  const defaultListId =
    priceLists.find((list) => list.is_default)?.id ?? priceLists[0]?.id ?? "";
  const [listId, setListId] = useState(defaultListId);
  const [customerId, setCustomerId] = useState(() => {
    const query = payload.customer_query?.trim().toLocaleLowerCase("vi") ?? "";
    const exact = customers.find(
      (customer) =>
        customer.name.toLocaleLowerCase("vi") === query ||
        customer.phone === query,
    );
    if (exact) return exact.id;
    return "";
  });
  const [selectedProducts, setSelectedProducts] = useState<
    Record<number, string>
  >(() =>
    Object.fromEntries(
      items.map((item, index) => {
        const exact = item.candidates.find(
          (candidate) =>
            candidate.name.toLocaleLowerCase("vi") ===
              item.search.toLocaleLowerCase("vi") ||
            candidate.sku.toLocaleLowerCase("vi") ===
              item.search.toLocaleLowerCase("vi"),
        );
        return [index, exact?.id ?? ""];
      }),
    ),
  );
  const [quantities, setQuantities] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      items.map((item, index) => [index, String(item.quantity)]),
    ),
  );
  const [excludedItems, setExcludedItems] = useState<Set<number>>(
    () => new Set(),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => focusDialog(dialogRef.current), []);

  const customer =
    customers.find((candidate) => candidate.id === customerId) ?? null;
  const selectedLines = useMemo(
    () =>
      items
        .map((item, index) => {
          const product =
            item.candidates.find(
              (candidate) => candidate.id === selectedProducts[index],
            ) ?? null;
          const quantity = Number(quantities[index]);
          const price = product?.product_prices.find(
            (entry) => entry.price_list_id === listId,
          )?.price;
          return { index, item, product, quantity, price };
        })
        .filter((line) => !excludedItems.has(line.index)),
    [excludedItems, items, listId, quantities, selectedProducts],
  );
  const valid =
    Boolean(listId) &&
    selectedLines.length > 0 &&
    selectedLines.every(
      (line) =>
        Boolean(line.product) &&
        hasSellableBundleItems(line.product!) &&
        Number.isFinite(line.quantity) &&
        line.quantity > 0 &&
        line.quantity <= ASSISTANT_ORDER_LINE_QUANTITY_MAX &&
        line.price !== undefined,
    );
  const subtotal = selectedLines.reduce(
    (total, line) =>
      total +
      (line.price ?? 0) * (Number.isFinite(line.quantity) ? line.quantity : 0),
    0,
  );

  async function createDraft() {
    if (!valid) {
      setError("Chọn bảng giá, sản phẩm có giá hợp lệ và số lượng lớn hơn 0.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const cart = selectedLines.map((line) => ({
        product: line.product!,
        quantity: Math.round(line.quantity * 1000) / 1000,
        price: line.price!,
      }));
      const values: PosOrderValues = {
        listId,
        customerId: customer?.id ?? "",
        customer: customer?.name ?? "",
        customerPhone: customer?.phone ?? "",
        customerAddress: customer?.address ?? "",
        note: payload.note ?? "",
        discount: 0,
        cart,
      };
      await onCreateDraft(action, values);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Không mở được đơn nháp trong POS.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalLayer
      className="assistant-action-overlay"
      onEscape={busy ? undefined : onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="assistant-action-dialog assistant-order-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-order-title"
        tabIndex={-1}
        onKeyDown={(event) => trapDialogFocus(event, dialogRef.current)}
      >
        <header className="assistant-dialog-heading">
          <div>
            <h2 id="assistant-order-title">Rà soát đơn nháp</h2>
            <p>
              Đơn sẽ được điền vào tab mới trong POS. Chưa có đơn bán hoặc thay
              đổi tồn kho nào được lưu. POS sẽ kiểm tra lại giá khi bạn hoàn
              tất.
            </p>
          </div>
          <AppButton
            variant="ghost"
            type="button"
            iconOnly
            aria-label="Đóng cửa sổ đơn nháp"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </AppButton>
        </header>
        <div className="assistant-dialog-content">
          <div className="assistant-fields-grid">
            <label className="assistant-field">
              <span>Khách hàng</span>
              <select
                className="field"
                value={customerId}
                disabled={busy}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                <option value="">Khách lẻ</option>
                {customers.map((candidate) => (
                  <option value={candidate.id} key={candidate.id}>
                    {candidate.name}
                    {candidate.phone ? ` · ${candidate.phone}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="assistant-field">
              <span>Bảng giá</span>
              <select
                className="field"
                value={listId}
                disabled={busy}
                onChange={(event) => setListId(event.target.value)}
              >
                <option value="">Chọn bảng giá</option>
                {priceLists.map((list) => (
                  <option value={list.id} key={list.id}>
                    {list.name}
                    {list.is_default ? " · Mặc định" : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {payload.customer_query && !customer && (
            <p className="assistant-inline-notice">
              Chưa chọn được khách hàng “{payload.customer_query}”. Đơn hiện để
              Khách lẻ.
            </p>
          )}
          {missingItems.length > 0 && (
            <p className="assistant-inline-notice" role="status">
              Đã bỏ qua mặt hàng không tìm thấy trong danh mục hàng hóa:{" "}
              {missingItems.map((item) => `“${item}”`).join(", ")}.
            </p>
          )}
          <section
            className="order-detail-items order-edit-items assistant-order-items"
            aria-labelledby="assistant-order-items-title"
          >
            <div className="order-detail-items-summary">
              <strong id="assistant-order-items-title">
                Sản phẩm · {selectedLines.length} dòng
              </strong>
              <span>
                Tổng số lượng{" "}
                <b>
                  {formatQuantity(
                    selectedLines.reduce(
                      (sum, line) =>
                        sum +
                        (Number.isFinite(line.quantity) ? line.quantity : 0),
                      0,
                    ),
                  )}
                </b>
              </span>
            </div>
            <div className="purchase-lines order-edit-lines assistant-order-lines">
              <div
                className="purchase-line purchase-line-header"
                aria-hidden="true"
              >
                <span>SẢN PHẨM</span>
                <span>SL</span>
                <span>ĐƠN GIÁ</span>
                <span>THÀNH TIỀN</span>
                <span></span>
              </div>
              {selectedLines.map((line) => {
                const { item, index, product, quantity, price } = line;
                return (
                  <div
                    className="purchase-line assistant-order-line"
                    key={`${item.search}-${index}`}
                  >
                    <div className="purchase-product-name assistant-order-product">
                      <strong>{item.search}</strong>
                      <label className="assistant-field">
                        <span>Chọn hàng hóa</span>
                        <select
                          className="field"
                          value={selectedProducts[index] ?? ""}
                          disabled={busy}
                          onChange={(event) =>
                            setSelectedProducts((current) => ({
                              ...current,
                              [index]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Chọn hàng hóa phù hợp</option>
                          {item.candidates.map((candidate) => {
                            const hasPrice = candidate.product_prices.some(
                              (entry) => entry.price_list_id === listId,
                            );
                            const canSell = hasSellableBundleItems(candidate);
                            return (
                              <option
                                value={candidate.id}
                                key={candidate.id}
                                disabled={!hasPrice || !canSell}
                              >
                                {candidate.name} · {candidate.sku}
                                {!canSell
                                  ? " · Combo chưa đủ thành phần"
                                  : hasPrice
                                    ? ""
                                    : " · Chưa có giá"}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <small>
                        {product
                          ? `${product.sku} · ${product.unit}`
                          : "Chưa chọn hàng hóa"}
                      </small>
                    </div>
                    <div className="purchase-quantity assistant-order-quantity">
                      <NumberInputField
                        ariaLabel={`Số lượng ${item.search}`}
                        min={0.001}
                        step={0.001}
                        value={quantity}
                        disabled={busy}
                        onChange={(value) =>
                          setQuantities((current) => ({
                            ...current,
                            [index]: String(value),
                          }))
                        }
                      />
                    </div>
                    <div className="purchase-cost assistant-order-unit-price">
                      {price === undefined
                        ? "Chưa có giá"
                        : `${formatVnd(price)} / ${product?.unit}`}
                    </div>
                    <div className="purchase-line-total assistant-order-line-total">
                      {price === undefined || !Number.isFinite(quantity)
                        ? "—"
                        : formatVnd(price * quantity)}
                    </div>
                    <AppButton
                      variant="danger"
                      type="button"
                      iconOnly
                      title="Bỏ mặt hàng khỏi đơn nháp"
                      aria-label={`Bỏ ${item.search} khỏi đơn nháp`}
                      disabled={busy}
                      onClick={() =>
                        setExcludedItems((current) =>
                          new Set(current).add(index),
                        )
                      }
                    >
                      <Trash2 size={16} />
                    </AppButton>
                  </div>
                );
              })}
            </div>
          </section>
          {payload.note && (
            <label className="assistant-field">
              <span>Ghi chú</span>
              <AppInput
                value={payload.note}
                readOnly
                aria-label="Ghi chú trong đơn nháp"
              />
            </label>
          )}
          <div className="assistant-order-subtotal">
            <span>Tạm tính</span>
            <strong>{formatVnd(subtotal)}</strong>
            <small>
              Chiết khấu và các thay đổi khác có thể nhập trong POS.
            </small>
          </div>
          {error && (
            <p className="assistant-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="assistant-dialog-footer">
          <AppButton
            variant="secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Quay lại
          </AppButton>
          <AppButton
            variant="primary"
            type="button"
            disabled={busy || !valid}
            iconLeft={<Check size={16} />}
            onClick={() => void createDraft()}
          >
            {busy ? "Đang mở POS…" : "Điền đơn nháp và mở POS"}
          </AppButton>
        </footer>
      </div>
    </ModalLayer>
  );
}

export function AssistantConfirmMutationDialog({
  action,
  onClose,
  onConfirm,
}: {
  action: AssistantAction;
  onClose: () => void;
  onConfirm: (
    actionId: string,
    operation: "cancel-order" | "apply-product-update",
  ) => Promise<unknown>;
}) {
  const payload = action.payload as Record<string, unknown>;
  const isOrderCancellation = action.kind === "order_delete";
  const product = (payload.product ?? {}) as Record<string, unknown>;
  const expected = (payload.expected ?? {}) as Record<string, unknown>;
  const changes = (payload.changes ?? {}) as Record<string, unknown>;
  const labels: Record<string, string> = {
    name: "Tên hàng",
    sku: "Mã hàng",
    unit: "Đơn vị",
    category_id: "Danh mục",
    is_active: "Tình trạng kinh doanh",
  };
  const valueText = (key: string, value: unknown, next = false) => {
    if (key === "category_id")
      return value === null
        ? "Không có danh mục"
        : String(
            (next ? payload.category_name : payload.current_category_name) ||
              "Danh mục đã chọn",
          );
    if (key === "is_active")
      return value ? "Đang kinh doanh" : "Ngừng kinh doanh";
    return value === null || value === undefined || value === ""
      ? "—"
      : String(value);
  };
  const dialogRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => focusDialog(dialogRef.current), []);

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await onConfirm(
        action.id,
        isOrderCancellation ? "cancel-order" : "apply-product-update",
      );
      onClose();
    } catch (confirmError) {
      setError(
        confirmError instanceof Error
          ? confirmError.message
          : "Không thực hiện được thao tác.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalLayer
      className="assistant-action-overlay"
      onEscape={busy ? undefined : onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="assistant-action-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistant-confirm-mutation-title"
        tabIndex={-1}
        onKeyDown={(event) => trapDialogFocus(event, dialogRef.current)}
      >
        <header className="assistant-dialog-heading">
          <div>
            <h2 id="assistant-confirm-mutation-title">
              {isOrderCancellation
                ? "Xác nhận hủy đơn hàng"
                : "Rà soát thông tin hàng hóa"}
            </h2>
            <p>
              {isOrderCancellation
                ? "Đơn sẽ được chuyển sang trạng thái đã hủy. Lịch sử được giữ lại và tồn kho được hoàn theo quy trình ERP."
                : "Kiểm tra các thay đổi trước khi lưu vào danh mục hàng hóa."}
            </p>
          </div>
          <AppButton
            variant="ghost"
            type="button"
            iconOnly
            aria-label="Đóng cửa sổ xác nhận"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </AppButton>
        </header>
        <div className="assistant-dialog-content">
          {isOrderCancellation ? (
            <dl className="assistant-action-summary">
              <div>
                <dt>Số đơn</dt>
                <dd>{String(payload.order_no ?? "—")}</dd>
              </div>
              <div>
                <dt>Khách hàng</dt>
                <dd>{String(payload.customer_name ?? "—")}</dd>
              </div>
              <div>
                <dt>Ngày tạo</dt>
                <dd>{String(payload.created_at ?? "—")}</dd>
              </div>
              <div>
                <dt>Tổng tiền</dt>
                <dd>{formatQuantity(Number(payload.total ?? 0))} đ</dd>
              </div>
            </dl>
          ) : (
            <>
              <p className="assistant-product-update-heading">
                {String(product.name ?? "Hàng hóa")} (
                {String(product.sku ?? "")})
              </p>
              <div className="assistant-preview-table-wrap">
                <table className="assistant-preview-table">
                  <thead>
                    <tr>
                      <th>Thuộc tính</th>
                      <th>Hiện tại</th>
                      <th>Sau cập nhật</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(changes).map(([key, value]) => (
                      <tr key={key}>
                        <td>{labels[key] ?? key}</td>
                        <td>{valueText(key, expected[key])}</td>
                        <td>
                          <strong>{valueText(key, value, true)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {error && (
            <p className="assistant-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="assistant-dialog-footer">
          <AppButton
            variant="secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Quay lại
          </AppButton>
          <AppButton
            variant="primary"
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy
              ? "Đang xử lý…"
              : isOrderCancellation
                ? "Hủy đơn hàng"
                : "Xác nhận cập nhật"}
          </AppButton>
        </footer>
      </div>
    </ModalLayer>
  );
}

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 2,
  }).format(value);
}
