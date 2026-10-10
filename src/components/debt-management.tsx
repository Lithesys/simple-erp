"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useDebounce } from "@/lib/debounce";
import { createClient } from "@/lib/supabase/client";
import { todayLocal } from "@/lib/format";
import { formatQuantity } from "@/lib/format";
import { AppButton } from "@/components/app-button";
import { AppInput } from "@/components/app-input";
import { AppSelect, type AppSelectOption } from "@/components/app-select";
import { ConfirmDialog, type ConfirmRequest } from "@/components/confirm-dialog";
import { CustomerPicker, type CustomerContact } from "@/components/customer-picker";
import { DataTable, type DataTableSort } from "@/components/data-table";
import { DateRangeInput } from "@/components/date-range-input";
import { InlineEditField } from "@/components/inline-edit-field";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { NumberInputField } from "@/components/number-input-field";
import { SearchInputField } from "@/components/search-input-field";
import { useInitialTableLoading } from "@/lib/use-initial-table-loading";
import type { DataColumn } from "@/components/data-table";
import { AppTable } from "@/components/app-table";

type DebtRow = {
  id: string;
  customer_id: string;
  customer_name: string;
  debt_item: string;
  quantity: number;
  debt_date: string;
  paid_date: string | null;
  total_rows: number;
  total_quantity: number;
};

type DebtMode = "list" | "report";
type DateRange = { from: string; to: string };

const pageSize = 20;
const initialSort: DataTableSort = { key: "debt_date", direction: "desc" };
const lastItemStorageKey = "debts.last-item";

function formatDebtDate(value: string | null) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function currentMonthRange(): DateRange {
  const [year, month] = todayLocal().split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-${String(month).padStart(2, "0")}-01`,
    to: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

function parseInlineDate(value: string, allowEmpty: boolean) {
  const trimmed = value.trim();
  if (!trimmed && allowEmpty) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  const year = Number(iso?.[1] ?? local?.[3]);
  const month = Number(iso?.[2] ?? local?.[2]);
  const day = Number(iso?.[3] ?? local?.[1]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  )
    throw new Error("Ngày không hợp lệ. Nhập theo dạng DD/MM/YYYY.");
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function DebtManagement({
  canRead,
  canCreate,
  canUpdate,
  canDelete,
  canReport,
}: {
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canReport: boolean;
}) {
  const supabase = createClient();
  const [mode, setMode] = useState<DebtMode>(() =>
    canRead || canUpdate || canDelete ? "list" : canReport ? "report" : "list",
  );
  const [rows, setRows] = useState<DebtRow[]>([]);
  const [debtItems, setDebtItems] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [savedSort, setSort] = useState<DataTableSort>(initialSort);
  const sort = savedSort;
  const [total, setTotal] = useState(0);
  const [totalQuantity, setTotalQuantity] = useState(0);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query);
  const [status, setStatus] = useState("all");
  const [listRange, setListRange] = useState<DateRange>({ from: "", to: "" });
  const [reportCustomer, setReportCustomer] = useState<CustomerContact>({
    id: "",
    name: "",
    phone: "",
    address: "",
  });
  const [reportItem, setReportItem] = useState("");
  const [reportRange, setReportRange] = useState<DateRange>(currentMonthRange);
  const [quickCustomer, setQuickCustomer] = useState<CustomerContact>({
    id: "",
    name: "",
    phone: "",
    address: "",
  });
  const [quickItem, setQuickItem] = useState("");
  const [quickQuantity, setQuickQuantity] = useState("");
  const [quickDebtDate, setQuickDebtDate] = useState(todayLocal());
  const [editing, setEditing] = useState<DebtRow | null>(null);
  const [editCustomer, setEditCustomer] = useState<CustomerContact>({
    id: "",
    name: "",
    phone: "",
    address: "",
  });
  const [editItem, setEditItem] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editDebtDate, setEditDebtDate] = useState("");
  const [editPaidDate, setEditPaidDate] = useState("");
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const confirmAction = useRef<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { loading, finishInitialLoad } = useInitialTableLoading();
  const canList = canRead || canUpdate || canDelete;
  const canViewRows = mode === "report" ? canReport : canList;
  const reportFiltersComplete = Boolean(reportCustomer.id && reportItem);
  const displayedRows = mode === "report" && !reportFiltersComplete ? [] : rows;
  const displayedTotal = mode === "report" && !reportFiltersComplete ? 0 : total;
  const displayedQuantity = mode === "report" && !reportFiltersComplete ? 0 : totalQuantity;

  const itemOptions = useMemo<AppSelectOption[]>(
    () => debtItems.map((item) => ({ value: item, label: item })),
    [debtItems],
  );

  useEffect(() => {
    try {
      const previousItem = window.localStorage.getItem(lastItemStorageKey) ?? "";
      if (previousItem)
        window.requestAnimationFrame(() => setQuickItem(previousItem));
    } catch {
      // The debt form remains available when browser storage is disabled.
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!canViewRows) {
      finishInitialLoad();
      return;
    }
    if (mode === "report" && (!reportCustomer.id || !reportItem)) {
      finishInitialLoad();
      return;
    }
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const range = mode === "report" ? reportRange : listRange;
          const result = await supabase.rpc("search_debts", {
            p_query: mode === "list" ? debouncedQuery.trim() : "",
            p_status: mode === "list" ? status : "all",
            p_customer_id: mode === "report" ? reportCustomer.id : null,
            p_item: mode === "report" ? reportItem : null,
            p_from: range.from || null,
            p_to: range.to || null,
            p_limit: pageSize,
            p_offset: page * pageSize,
            p_sort: sort.key,
            p_direction: sort.direction,
          });
          if (result.error) throw result.error;
          if (!active) return;
          const data = (result.data ?? []) as DebtRow[];
          setRows(data);
          setTotal(Number(data[0]?.total_rows ?? 0));
          setTotalQuantity(Number(data[0]?.total_quantity ?? 0));
          setError("");
          if (page > 0 && data.length === 0) setPage((current) => current - 1);
        } catch (caught) {
          if (!active) return;
          setError(caught instanceof Error ? caught.message : "Không tải được danh sách nợ.");
          setRows([]);
          setTotal(0);
          setTotalQuantity(0);
        } finally {
          if (active) finishInitialLoad();
        }
      })();
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    canViewRows,
    debouncedQuery,
    finishInitialLoad,
    listRange,
    mode,
    page,
    reportCustomer.id,
    reportItem,
    reportRange,
    revision,
    sort,
    status,
    supabase,
  ]);

  useEffect(() => {
    let active = true;
    if (!canViewRows) return;
    void (async () => {
      const result = await supabase
        .from("debts")
        .select("debt_item")
        .order("debt_item", { ascending: true })
        .limit(500);
      if (!active || result.error) return;
      const data = (result.data ?? []) as { debt_item: string }[];
      const items = Array.from(
        new Set(data.map((item) => item.debt_item).filter(Boolean)),
      );
      setDebtItems(items);
    })();
    return () => {
      active = false;
    };
  }, [canViewRows, revision, supabase]);

  function rememberItem(value: string) {
    setQuickItem(value);
    if (value.trim()) {
      try {
        window.localStorage.setItem(lastItemStorageKey, value.trim());
      } catch {
        // Keep the current item in component state if storage is unavailable.
      }
      setDebtItems((items) =>
        items.includes(value.trim()) ? items : [...items, value.trim()].sort(),
      );
    }
  }

  function changeMode(nextMode: DebtMode) {
    if (nextMode === "report" && !canReport) return;
    if (nextMode === "list" && !canList) return;
    setMode(nextMode);
    setPage(0);
  }

  async function createDebt() {
    if (!canCreate || busy) return;
    setError("");
    const item = quickItem.trim();
    const amount = Number(quickQuantity);
    if (!quickCustomer.id) {
      setError("Vui lòng chọn khách hàng.");
      return;
    }
    if (!item) {
      setError("Vui lòng nhập item nợ.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Số lượng nợ phải lớn hơn 0.");
      return;
    }
    if (!quickDebtDate) {
      setError("Vui lòng chọn ngày nợ.");
      return;
    }
    setBusy(true);
    const result = await supabase.from("debts").insert({
      customer_id: quickCustomer.id,
      debt_item: item,
      quantity: amount,
      debt_date: quickDebtDate,
    });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    rememberItem(item);
    setQuickQuantity("");
    setPage(0);
    setRevision((current) => current + 1);
  }

  async function updateDebt(
    id: string,
    values: Partial<Pick<DebtRow, "customer_id" | "debt_item" | "quantity" | "debt_date" | "paid_date">>,
  ) {
    setError("");
    setBusyRowId(id);
    const result = await supabase.from("debts").update(values).eq("id", id);
    setBusyRowId(null);
    if (result.error) {
      setError(result.error.message);
      throw result.error;
    }
    setRevision((current) => current + 1);
  }

  async function togglePaid(row: DebtRow) {
    if (!canUpdate || busyRowId) return;
    try {
      await updateDebt(row.id, {
        paid_date: row.paid_date ? null : todayLocal(),
      });
    } catch {
      // The error is displayed above the table.
    }
  }

  function editRow(row: DebtRow) {
    setEditing(row);
    setEditCustomer({
      id: row.customer_id,
      name: row.customer_name,
      phone: "",
      address: "",
    });
    setEditItem(row.debt_item);
    setEditQuantity(String(row.quantity));
    setEditDebtDate(row.debt_date);
    setEditPaidDate(row.paid_date ?? "");
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const amount = Number(editQuantity);
    if (!editCustomer.id || !editItem.trim()) {
      setError("Vui lòng chọn khách hàng và nhập item nợ.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Số lượng nợ phải lớn hơn 0.");
      return;
    }
    if (!editDebtDate) {
      setError("Vui lòng chọn ngày nợ.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await supabase
      .from("debts")
      .update({
        customer_id: editCustomer.id,
        debt_item: editItem.trim(),
        quantity: amount,
        debt_date: editDebtDate,
        paid_date: editPaidDate || null,
      })
      .eq("id", editing.id);
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    rememberItem(editItem.trim());
    setEditing(null);
    setRevision((current) => current + 1);
  }

  function requestDelete(row: DebtRow) {
    confirmAction.current = async () => {
      setBusyRowId(row.id);
      setError("");
      const result = await supabase.from("debts").delete().eq("id", row.id);
      setBusyRowId(null);
      if (result.error) {
        setError(result.error.message);
        return;
      }
      setRevision((current) => current + 1);
    };
    setConfirmRequest({
      title: "Xóa khoản nợ?",
      message: `Xóa khoản nợ “${row.debt_item}” của ${row.customer_name}?`,
      confirmLabel: "Xóa khoản nợ",
    });
  }

  const columns: DataColumn<DebtRow>[] = [
    {
      key: "customer_name",
      label: "Khách hàng",
      value: (row) => row.customer_name,
      total: mode === "report" ? <strong>Tổng</strong> : undefined,
      render: (row) => row.customer_name,
    },
    {
      key: "debt_item",
      label: "Item nợ",
      value: (row) => row.debt_item,
      render: (row) => row.debt_item,
    },
    {
      key: "quantity",
      label: "Số lượng nợ",
      value: (row) => row.quantity,
      align: "right",
      total: mode === "report" ? formatQuantity(displayedQuantity) : undefined,
      render: (row) => formatQuantity(row.quantity),
    },
    {
      key: "debt_date",
      label: "Ngày nợ",
      value: (row) => row.debt_date,
      render: (row) => (
        <InlineEditField
          value={formatDebtDate(row.debt_date)}
          ariaLabel={`Ngày nợ của ${row.customer_name}`}
          disabled={!canUpdate}
          onError={setError}
          onSave={async (value) => {
            const nextDate = parseInlineDate(value, false);
            if (!nextDate) throw new Error("Vui lòng nhập ngày nợ.");
            await updateDebt(row.id, { debt_date: nextDate });
          }}
        />
      ),
    },
    {
      key: "status",
      label: "Trạng thái",
      sortable: false,
      value: (row) => (row.paid_date ? "paid" : "unpaid"),
      render: (row) => (
        <AppButton
          variant="ghost"
          type="button"
          className={`debt-status${row.paid_date ? " debt-status--paid" : " debt-status--unpaid"}`}
          disabled={!canUpdate || busyRowId === row.id}
          aria-label={row.paid_date ? "Đánh dấu đang nợ" : "Đánh dấu đã trả nợ"}
          onClick={() => void togglePaid(row)}
        >
          {row.paid_date ? "Đã trả" : "Đang nợ"}
        </AppButton>
      ),
    },
    {
      key: "paid_date",
      label: "Ngày trả nợ",
      value: (row) => row.paid_date ?? "",
      render: (row) => (
        <InlineEditField
          value={formatDebtDate(row.paid_date)}
          ariaLabel={`Ngày trả nợ của ${row.customer_name}`}
          disabled={!canUpdate}
          onError={setError}
          onSave={async (value) => {
            const nextDate = parseInlineDate(value, true);
            await updateDebt(row.id, { paid_date: nextDate });
          }}
        />
      ),
    },
    ...(canUpdate || canDelete
      ? [
          {
            key: "actions",
            label: "Thao tác",
            hideable: false,
            sortable: false,
            draggable: false,
            render: (row: DebtRow) => (
              <>
                {canUpdate && (
                  <AppButton
                    variant="ghost"
                    type="button"
                    aria-label={`Sửa khoản nợ ${row.debt_item} của ${row.customer_name}`}
                    disabled={busyRowId === row.id}
                    onClick={() => editRow(row)}
                  >
                    <Pencil size={16} />
                  </AppButton>
                )}
                {canDelete && (
                  <AppButton
                    variant="ghost"
                    type="button"
                    aria-label={`Xóa khoản nợ ${row.debt_item} của ${row.customer_name}`}
                    disabled={busyRowId === row.id}
                    onClick={() => requestDelete(row)}
                  >
                    <Trash2 size={16} />
                  </AppButton>
                )}
              </>
            ),
          },
        ]
      : []),
  ];

  function renderQuickAddRow(visibleColumns: DataColumn<DebtRow>[]) {
    if (!canCreate) return null;
    return (
      <AppTable.Row className="debt-quick-add-row" aria-label="Thêm khoản nợ">
        {visibleColumns.map((column) => {
          let value: React.ReactNode = null;
          if (column.key === "customer_name")
            value = (
              <CustomerPicker
                searchOnly
                searchLabel="Khách hàng"
                placeholder="Tìm khách hàng"
                value={quickCustomer}
                onChange={setQuickCustomer}
                disabled={busy}
              />
            );
          else if (column.key === "debt_item")
            value = (
              <AppInput
                className="field debt-quick-input"
                aria-label="Item nợ mới"
                maxLength={160}
                placeholder="Item nợ"
                value={quickItem}
                onChange={(event) => rememberItem(event.target.value)}
              />
            );
          else if (column.key === "quantity")
            value = (
              <NumberInputField
                className="field debt-quick-input"
                ariaLabel="Số lượng nợ mới"
                value={quickQuantity}
                min={0}
                step={0.001}
                onChange={setQuickQuantity}
              />
            );
          else if (column.key === "debt_date")
            value = (
              <AppInput
                className="field debt-quick-input"
                type="date"
                aria-label="Ngày nợ mới"
                value={quickDebtDate}
                onChange={(event) => setQuickDebtDate(event.target.value)}
              />
            );
          else if (column.key === "status")
            value = <span className="debt-status debt-status--unpaid">Đang nợ</span>;
          else if (column.key === "paid_date") value = <span className="muted">—</span>;
          else if (column.key === "actions")
            value = (
              <AppButton
                variant="primary"
                type="button"
                className="debt-quick-add-button"
                disabled={busy}
                aria-label="Thêm khoản nợ"
                onClick={() => void createDebt()}
              >
                <Plus size={15} /> Thêm
              </AppButton>
            );
          return (
            <AppTable.Cell key={column.key} align={column.align}>
              {value}
            </AppTable.Cell>
          );
        })}
      </AppTable.Row>
    );
  }

  const emptyMessage =
    mode === "report" && !reportFiltersComplete
      ? "Chọn khách hàng và item nợ để xem báo cáo."
      : !canViewRows
        ? "Bạn có quyền thêm khoản nợ nhưng chưa được cấp quyền xem danh sách."
        : "Không tìm thấy khoản nợ phù hợp.";

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Công nợ</h1>
          <p>Quản lý các khoản nợ riêng, không gắn với hàng hóa bán.</p>
        </div>
      </div>
      <div className="customer-table-workspace debt-workspace">
        <aside className="product-filters card debt-filter-panel">
          <h2 className="filter-panel-title">Bộ lọc</h2>
          <div className="debt-mode-switch" role="group" aria-label="Chế độ công nợ">
            <AppButton
              variant={mode === "list" ? "primary" : "secondary"}
              type="button"
              aria-pressed={mode === "list"}
              disabled={!canList}
              onClick={() => changeMode("list")}
            >
              Danh sách nợ
            </AppButton>
            <AppButton
              variant={mode === "report" ? "primary" : "secondary"}
              type="button"
              aria-pressed={mode === "report"}
              disabled={!canReport}
              title={!canReport ? "Tài khoản chưa được cấp quyền xem báo cáo nợ." : undefined}
              onClick={() => changeMode("report")}
            >
              Báo cáo nợ
            </AppButton>
          </div>
          {mode === "list" ? (
            <>
              <label className="form-label">
                Tìm khoản nợ
                <SearchInputField
                  aria-label="Tìm theo khách hàng hoặc item nợ"
                  placeholder="Khách hàng hoặc item nợ"
                  value={query}
                  onChange={(value) => {
                    setQuery(value);
                    setPage(0);
                  }}
                />
              </label>
              <label className="form-label">
                Trạng thái
                <AppSelect
                  ariaLabel="Lọc theo trạng thái nợ"
                  options={[
                    { value: "all", label: "Tất cả trạng thái" },
                    { value: "unpaid", label: "Đang nợ" },
                    { value: "paid", label: "Đã trả" },
                  ]}
                  value={status}
                  onChange={(value) => {
                    setStatus(value);
                    setPage(0);
                  }}
                />
              </label>
              <label className="form-label">
                Ngày nợ
                <DateRangeInput
                  ariaLabel="Lọc khoảng ngày nợ"
                  start={listRange.from}
                  end={listRange.to}
                  onChange={(from, to) => {
                    setListRange({ from, to });
                    setPage(0);
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label className="form-label">
                Khách hàng <span aria-hidden="true">*</span>
                <CustomerPicker
                  searchOnly
                  searchLabel="Khách hàng"
                  placeholder="Tìm khách hàng"
                  value={reportCustomer}
                  onChange={(value) => {
                    setReportCustomer(value);
                    if (value.id) setQuickCustomer(value);
                    setPage(0);
                  }}
                  disabled={false}
                />
              </label>
              <label className="form-label">
                Item nợ <span aria-hidden="true">*</span>
                <AppSelect
                  ariaLabel="Item nợ trong báo cáo"
                  options={itemOptions}
                  value={reportItem}
                  onChange={(value) => {
                    setReportItem(value);
                    if (value) rememberItem(value);
                    setPage(0);
                  }}
                  placeholder="Chọn item nợ"
                  isSearchable
                />
              </label>
              <label className="form-label">
                Khoảng ngày nợ
                <DateRangeInput
                  ariaLabel="Khoảng ngày báo cáo nợ"
                  start={reportRange.from}
                  end={reportRange.to}
                  onChange={(from, to) => {
                    setReportRange({ from, to });
                    setPage(0);
                  }}
                />
              </label>
              <p className="muted debt-required-note">Chọn đủ khách hàng và item nợ để xem báo cáo.</p>
            </>
          )}
        </aside>
        <div className="debt-results">
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : (
            <section className="card table-wrap">
              <DataTable
                storageKey="debts"
                serverSort={{
                  value: sort,
                  onChange: (nextSort) => {
                    setSort(nextSort);
                    setPage(0);
                  },
                }}
                rows={displayedRows}
                rowKey={(row) => row.id}
                totalRows={displayedTotal}
                showSummaryRow={mode === "report"}
                leadingRows={renderQuickAddRow}
                empty={emptyMessage}
                toolbarSummary={
                  <span>
                    {mode === "report" ? "Tổng số lượng:" : "Số khoản nợ:"}{" "}
                    <b>{mode === "report" ? formatQuantity(displayedQuantity) : displayedTotal}</b>
                  </span>
                }
                columns={columns}
              />
              <div className="pagination">
                <span>
                  Trang {page + 1} / {Math.max(1, Math.ceil(displayedTotal / pageSize))}
                </span>
                <div>
                  <AppButton
                    variant="secondary"
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
                  >
                    Trước
                  </AppButton>
                  <AppButton
                    variant="secondary"
                    type="button"
                    disabled={(page + 1) * pageSize >= displayedTotal}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Sau
                  </AppButton>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
      <ConfirmDialog
        request={confirmRequest}
        onCancel={() => {
          confirmAction.current = null;
          setConfirmRequest(null);
        }}
        onConfirm={() => {
          const action = confirmAction.current;
          confirmAction.current = null;
          setConfirmRequest(null);
          if (action) void action();
        }}
      />
      {editing && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setEditing(null);
          }}
        >
          <form
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-label="Sửa khoản nợ"
            onSubmit={(event) => void saveEdit(event)}
          >
            <div className="modal-title">
              <h2>Sửa khoản nợ</h2>
            </div>
            <div className="debt-edit-form">
              <label className="form-label">
                Khách hàng
                <CustomerPicker
                  searchOnly
                  searchLabel="Khách hàng"
                  placeholder="Tìm khách hàng"
                  value={editCustomer}
                  onChange={setEditCustomer}
                  disabled={busy}
                />
              </label>
              <label className="form-label">
                Item nợ
                <AppInput
                  className="field"
                  required
                  maxLength={160}
                  value={editItem}
                  onChange={(event) => setEditItem(event.target.value)}
                />
              </label>
              <label className="form-label">
                Số lượng nợ
                <NumberInputField
                  ariaLabel="Số lượng nợ"
                  value={editQuantity}
                  min={0}
                  step={0.001}
                  onChange={setEditQuantity}
                />
              </label>
              <label className="form-label">
                Ngày nợ
                <AppInput
                  className="field"
                  type="date"
                  required
                  value={editDebtDate}
                  onChange={(event) => setEditDebtDate(event.target.value)}
                />
              </label>
              <label className="form-label">
                Ngày trả nợ
                <AppInput
                  className="field"
                  type="date"
                  value={editPaidDate}
                  onChange={(event) => setEditPaidDate(event.target.value)}
                />
              </label>
            </div>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <div className="form-actions">
              <AppButton
                variant="secondary"
                type="button"
                disabled={busy}
                onClick={() => setEditing(null)}
              >
                Hủy
              </AppButton>
              <AppButton variant="primary" disabled={busy}>
                {busy ? "Đang lưu…" : "Lưu khoản nợ"}
              </AppButton>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
