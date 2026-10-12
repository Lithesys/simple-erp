import { AppTable } from "@/components/app-table";
import { formatQuantity, formatVnd } from "@/lib/format";

export type ReceiptPrintData = {
  order_no: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  price_list_name: string;
  subtotal: number;
  discount: number;
  total: number;
  created_at: string;
};

export type ReceiptPrintItem = {
  key: string;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export function ReceiptPrint({
  receipt,
  items,
  isDraft = false,
}: {
  receipt: ReceiptPrintData;
  items: ReceiptPrintItem[];
  isDraft?: boolean;
}) {
  return (
    <article
      className="print-only"
      style={{
        fontFamily: "var(--font-family)",
        color: "var(--print-text)",
        fontSize: 11,
      }}
    >
      <div
        style={{
          textAlign: "center",
          borderBottom: "1px dashed var(--print-border)",
          paddingBottom: 9,
          marginBottom: 8,
        }}
      >
        <b style={{ fontSize: 15 }}>LAN DUY LINH</b>
        <div>{isDraft ? "PHIẾU IN NHÁP" : "HÓA ĐƠN BÁN HÀNG"}</div>
        <div>{receipt.created_at}</div>
      </div>
      <div>Mã đơn: {receipt.order_no}</div>
      <div>
        Khách hàng: <b>{receipt.customer_name}</b>
      </div>
      <div>Số điện thoại: {receipt.customer_phone || "—"}</div>
      <div style={{ overflowWrap: "anywhere" }}>
        Địa chỉ: {receipt.customer_address || "—"}
      </div>
      <div>Bảng giá: {receipt.price_list_name}</div>
      <AppTable
        className="receipt-items-table"
        style={{
          minWidth: 0,
          width: "100%",
          tableLayout: "fixed",
          fontSize: 10,
          marginTop: 9,
        }}
      >
        <colgroup>
          <col style={{ width: "33%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "21%" }} />
          <col style={{ width: "21%" }} />
        </colgroup>
        <thead>
          <tr>
            <th style={{ padding: "4px 1px", textAlign: "left" }}>Hàng hóa</th>
            <th style={{ padding: "4px 1px", textAlign: "left" }}>ĐVT</th>
            <th
              className="receipt-quantity-cell"
              style={{ padding: "4px 1px", textAlign: "right" }}
            >
              SL
            </th>
            <th
              className="receipt-money-cell"
              style={{ padding: "4px 1px", textAlign: "right" }}
            >
              Giá
            </th>
            <th
              className="receipt-money-cell"
              style={{ padding: "4px 1px", textAlign: "right" }}
            >
              Tiền
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key}>
              <td
                className="receipt-product-name"
                style={{ padding: "5px 1px", overflowWrap: "anywhere" }}
              >
                <b>{item.name}</b>
              </td>
              <td style={{ padding: "5px 1px", overflowWrap: "anywhere" }}>
                {item.unit}
              </td>
              <td
                className="receipt-quantity-cell"
                style={{ padding: "5px 1px", textAlign: "right" }}
              >
                {formatQuantity(item.quantity)}
              </td>
              <td
                className="receipt-money-cell"
                style={{ padding: "5px 1px", textAlign: "right" }}
              >
                {formatVnd(item.unitPrice)}
              </td>
              <td
                className="receipt-money-cell"
                style={{ padding: "5px 1px", textAlign: "right" }}
              >
                {formatVnd(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </AppTable>
      <div
        style={{
          borderTop: "1px dashed var(--print-border)",
          paddingTop: 7,
          marginTop: 7,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Tổng tiền hàng</span>
          <b>{formatVnd(receipt.subtotal)}</b>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            marginTop: 4,
          }}
        >
          <span>Giảm giá</span>
          <b>{formatVnd(receipt.discount)}</b>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 14,
            marginTop: 6,
          }}
        >
          <b>THANH TOÁN</b>
          <b>{formatVnd(receipt.total)}</b>
        </div>
      </div>
      <div style={{ textAlign: "center", marginTop: 15 }}>
        Xin cảm ơn quý khách!
      </div>
    </article>
  );
}
