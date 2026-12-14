"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Boxes,
  ChevronDown,
  Clock3,
  Plus,
  Settings2,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { useDebounce } from "@/lib/debounce";
import { createClient } from "@/lib/data/client";
import { todayLocal } from "@/lib/format";
import { formatQuantity } from "@/lib/format";
import { AppButton } from "@/components/app-button";
import { StatusBadge } from "@/components/status-badge";
import { AppInput } from "@/components/app-input";
import { AppPagination } from "@/components/app-pagination";
import { AppSelect, type AppSelectOption } from "@/components/app-select";
import {
  DataExportFieldModal,
  DataExportMenu,
  type DataExportFieldGroup,
} from "@/components/data-export-controls";
import {
  ConfirmDialog,
  type ConfirmRequest,
} from "@/components/confirm-dialog";
import {
  CustomerPicker,
  type CustomerContact,
} from "@/components/customer-picker";
import { FilterPanel } from "@/components/filter-panel";
import { DataTable, type DataTableSort } from "@/components/data-table";
import { AppTable } from "@/components/app-table";
import { EntityDetailModal } from "@/components/entity-detail-modal";
import { ModalLayer } from "@/components/modal-layer";
import { MobileTableToolbarMetrics } from "@/components/mobile-table-toolbar-metrics";
import { DateRangeInput } from "@/components/date-range-input";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { NumberInputField } from "@/components/number-input-field";
import { SearchInputField } from "@/components/search-input-field";
import { useInitialTableLoading } from "@/lib/use-initial-table-loading";
import { useEntityDetailId } from "@/lib/use-entity-detail-id";
import type { DataColumn } from "@/components/data-table";
import { currentMonthDateRange, type DateRange } from "@/lib/debt-date-range";
import { usePreference } from "@/lib/preferences";
import { createCsv, downloadCsvFile } from "@/lib/csv-export";
import { useStableCallback } from "@/lib/use-stable-callback";

type DebtRow = {
  id: string;
  customer_id: string;
  customer_name: string;
  debt_item_id: string | null;
  debt_item: string;
  quantity: number;
  debt_date: string;
  paid_date: string | null;
  total_debt: number;
  total_paid: number;
  total_rows: number;
  total_quantity: number;
};
type DebtTransaction = {
  id: string;
  transaction_type: "debt" | "repayment";
  quantity: number;
  debt_date: string;
  paid_date: string | null;
};
type DebtDetail = DebtRow & { transactions: DebtTransaction[] };
type DebtEntryDraft = {
  key: string;
  customer: CustomerContact;
  itemId: string;
  quantity: string;
};
type DebtTypeCreateSource = "filter" | { rowKey: string };

type DebtItem = { id: string; name: string; default_quantity: number };

const pageSize = 20;
const initialSort: DataTableSort = { key: "debt_date", direction: "desc" };
const createDebtItemOption = "__create_debt_item__";
const allDebtItemsOption = "__all_debt_items__";

function formatDebtDate(value: string | null) {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
}

function createDebtEntryDraft(): DebtEntryDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    customer: { id: "", name: "", phone: "", address: "" },
    itemId: "",
    quantity: "",
  };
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
  const detailModal = useEntityDetailId();
  const [rows, setRows] = useState<DebtRow[]>([]);
  const [debtTypes, setDebtTypes] = useState<DebtItem[]>([]);
  const [debtItems, setDebtItems] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [savedSort, setSort] = useState<DataTableSort>(initialSort);
  const sort = savedSort;
  const [total, setTotal] = useState(0);
  const [totalQuantity, setTotalQuantity] = useState(0);
  const [query, setQuery] = useState("");
  const [queryDraft, setQueryDraft] = useState("");
  const debouncedQuery = useDebounce(query);
  const [status, setStatus] = useState("all");
  const [dateRange, setDateRange, dateRangeReady] = usePreference<DateRange>(
    "debts.date-range",
    currentMonthDateRange(),
  );
  const [filterCustomer, setFilterCustomer] = useState<CustomerContact>({
    id: "",
    name: "",
    phone: "",
    address: "",
  });
  const [filterItem, setFilterItem] = useState("");
  const addMenuRef = useRef<HTMLDivElement>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [debtEntryMode, setDebtEntryMode] = useState<"single" | "multi" | null>(null);
  const [entryRows, setEntryRows] = useState<DebtEntryDraft[]>([]);
  const [entryDate, setEntryDate] = useState(todayLocal());
  const [entryError, setEntryError] = useState("");
  const [editing, setEditing] = useState<DebtTransaction | null>(null);
  const [editingContext, setEditingContext] = useState<DebtRow | null>(null);
  const [viewingDebt, setViewingDebt] = useState<DebtDetail | null>(null);
  const [detailLoadError, setDetailLoadError] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [editCustomer, setEditCustomer] = useState<CustomerContact>({
    id: "",
    name: "",
    phone: "",
    address: "",
  });
  const [editItem, setEditItem] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editDebtDate, setEditDebtDate] = useState("");
  const [editTransactionType, setEditTransactionType] = useState<"debt" | "repayment">("debt");
  const [createTypeSource, setCreateTypeSource] = useState<DebtTypeCreateSource | null>(null);
  const [newTypeName, setNewTypeName] = useState("");
  const [newTypeDefaultQuantity, setNewTypeDefaultQuantity] = useState("0");
  const [typeManagerOpen, setTypeManagerOpen] = useState(false);
  const [typeDrafts, setTypeDrafts] = useState<Record<string, string>>({});
  const [typeQuantityDrafts, setTypeQuantityDrafts] = useState<Record<string, string>>({});
  const [savingTypeId, setSavingTypeId] = useState<string | null>(null);
  const [typeBusy, setTypeBusy] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(
    null,
  );
  const confirmAction = useRef<(() => Promise<void>) | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [detailExportOpen, setDetailExportOpen] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    const id = detailModal.id;
    if (!id || !(canRead || canUpdate || canDelete || canReport)) return;
    let active = true;
    void (async () => {
      try {
        const debtResult = await supabase
          .from("debts")
          .select("id,customer_id,debt_item,debt_item_id,quantity,debt_date,paid_date,transaction_type")
          .eq("id", id)
          .maybeSingle();
        if (!active) return;
        if (debtResult.error || !debtResult.data) {
          setDetailLoadError({
            id,
            message: debtResult.error?.message ?? "Không tìm thấy khoản nợ.",
          });
          return;
        }
        const customerResult = await supabase
          .from("customers")
          .select("name")
          .eq("id", debtResult.data.customer_id)
          .maybeSingle();
        if (!active) return;
        if (customerResult.error) {
          setDetailLoadError({ id, message: customerResult.error.message });
          return;
        }
        let historyQuery = supabase
          .from("debts")
          .select("id,transaction_type,quantity,debt_date,paid_date")
          .eq("customer_id", debtResult.data.customer_id);
        historyQuery = debtResult.data.debt_item_id
          ? historyQuery.eq("debt_item_id", debtResult.data.debt_item_id)
          : historyQuery
              .is("debt_item_id", null)
              .eq("debt_item", debtResult.data.debt_item);
        const historyResult = await historyQuery
          .order("debt_date", { ascending: false })
          .order("created_at", { ascending: false });
        if (!active) return;
        if (historyResult.error) {
          setDetailLoadError({ id, message: historyResult.error.message });
          return;
        }
        const historyRows = (historyResult.data ?? []) as {
          id: string;
          transaction_type: string;
          quantity: number | string;
          debt_date: string;
          paid_date: string | null;
        }[];
        const transactions: DebtTransaction[] = historyRows.map((item) => ({
          ...item,
          transaction_type: item.transaction_type as "debt" | "repayment",
          quantity: Number(item.quantity),
        }));
        const totalDebt = transactions
          .filter((item) => item.transaction_type === "debt")
          .reduce((sum, item) => sum + item.quantity, 0);
        const totalPaid = transactions
          .filter((item) => item.transaction_type === "repayment")
          .reduce((sum, item) => sum + item.quantity, 0);
        setViewingDebt({
          ...debtResult.data,
          debt_item_id: debtResult.data.debt_item_id,
          quantity: Number(debtResult.data.quantity),
          customer_name: customerResult.data?.name ?? "",
          total_debt: totalDebt,
          total_paid: totalPaid,
          total_rows: 1,
          total_quantity: Math.max(0, totalDebt - totalPaid),
          transactions,
        });
      } catch (caught) {
        if (!active) return;
        setDetailLoadError({
          id,
          message:
            caught instanceof Error
              ? caught.message
              : "Không tải được khoản nợ.",
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [canDelete, canRead, canReport, canUpdate, detailModal, revision, supabase]);

  const activeViewingDebt =
    viewingDebt?.id === detailModal.id ? viewingDebt : null;
  const detailLoading = Boolean(
    detailModal.id &&
    (canRead || canUpdate || canDelete || canReport) &&
    !activeViewingDebt &&
    detailLoadError?.id !== detailModal.id,
  );

  function closeDebtDetail() {
    detailModal.close();
    setViewingDebt(null);
    setDetailLoadError(null);
    setError("");
  }
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>([]);
  const { loading, refreshing, startLoading, finishInitialLoad } =
    useInitialTableLoading();
  const canList = canRead || canUpdate || canDelete;
  const summaryFiltersComplete = Boolean(filterCustomer.id && filterItem);
  const canViewRows = canList || (canReport && summaryFiltersComplete);
  const showSummaryRow = canReport && summaryFiltersComplete;
  const canLoadDebtFilters = canList || canReport || canCreate;
  const displayedRows = canViewRows ? rows : [];
  const displayedTotal = canViewRows ? total : 0;
  const displayedQuantity = canViewRows ? totalQuantity : 0;

  const itemOptions = useMemo<AppSelectOption[]>(
    () => [
      ...(canCreate
        ? [
            {
              value: createDebtItemOption,
              label: "Tạo mới",
              appearance: "primary" as const,
            },
          ]
        : []),
      { value: allDebtItemsOption, label: "Tất cả loại nợ" },
      ...debtItems.map((item) => ({ value: item, label: item })),
    ],
    [canCreate, debtItems],
  );
  const editItemOptions = useMemo<AppSelectOption[]>(() => {
    const options = debtTypes.map((item) => ({
      value: item.id,
      label: item.name,
    }));
    if (editItem && !options.some((option) => option.value === editItem)) {
      options.push({ value: editItem, label: editingContext?.debt_item ?? editItem });
    }
    return options;
  }, [debtTypes, editItem, editingContext?.debt_item]);

  const openDebtEntry = useCallback((mode: "single" | "multi") => {
    const row = createDebtEntryDraft();
    setEntryError("");
    setEntryDate(todayLocal());
    setEntryRows([row]);
    setDebtEntryMode(mode);
    setAddMenuOpen(false);
    window.requestAnimationFrame(() =>
      document
        .getElementById(`debt-entry-customer-${row.key}`)
        ?.querySelector<HTMLInputElement>("input")
        ?.focus(),
    );
  }, []);

  useEffect(() => {
    if (!addMenuOpen) return;
    function closeOnOutside(event: PointerEvent) {
      if (!addMenuRef.current?.contains(event.target as Node))
        setAddMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setAddMenuOpen(false);
    }
    window.addEventListener("pointerdown", closeOnOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [addMenuOpen]);

  useEffect(() => {
    if (!canCreate) return;
    function focusCustomer(event: KeyboardEvent) {
      if (event.key !== "F4" || editing || busy || debtEntryMode) return;
      event.preventDefault();
      openDebtEntry("single");
    }
    window.addEventListener("keydown", focusCustomer);
    return () => window.removeEventListener("keydown", focusCustomer);
  }, [busy, canCreate, debtEntryMode, editing, openDebtEntry]);

  useEffect(() => {
    let active = true;
    if (!dateRangeReady) return;
    if (!canViewRows) {
      finishInitialLoad();
      return;
    }
    startLoading();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await supabase.rpc("search_debts", {
            p_query: debouncedQuery.trim(),
            p_status: status,
            p_customer_id: filterCustomer.id || null,
            p_item: filterItem || null,
            p_from: dateRange.from || null,
            p_to: dateRange.to || null,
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
          setError(
            caught instanceof Error
              ? caught.message
              : "Không tải được danh sách nợ.",
          );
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
    dateRangeReady,
    debouncedQuery,
    dateRange,
    startLoading,
    finishInitialLoad,
    page,
    filterCustomer.id,
    filterItem,
    revision,
    sort,
    status,
    supabase,
  ]);

  useEffect(() => {
    let active = true;
    if (!canLoadDebtFilters) return;
    void (async () => {
      const [typesResult, legacyResult] = await Promise.all([
        supabase.from("debt_items").select("id,name,default_quantity").order("name"),
        supabase
          .from("debts")
          .select("debt_item")
          .is("debt_item_id", null)
          .order("debt_item", { ascending: true })
          .limit(500),
      ]);
      if (!active) return;
      if (typesResult.error || legacyResult.error) {
        setError(
          typesResult.error?.message ??
            legacyResult.error?.message ??
            "Không tải được loại nợ.",
        );
        return;
      }
      const types = (typesResult.data ?? []) as DebtItem[];
      const legacy = (legacyResult.data ?? []) as { debt_item: string }[];
      const names = Array.from(
        new Set([
          ...types.map((item) => item.name),
          ...legacy.map((item) => item.debt_item).filter(Boolean),
        ]),
      ).sort((a, b) => a.localeCompare(b, "vi"));
      setDebtTypes(types);
      setDebtItems(names);
    })();
    return () => {
      active = false;
    };
  }, [canLoadDebtFilters, revision, supabase]);

  function openCreateType(source: DebtTypeCreateSource) {
    setError("");
    setNewTypeName("");
    setNewTypeDefaultQuantity("0");
    setCreateTypeSource(source);
  }

  async function createDebtType(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typeBusy || !createTypeSource) return;
    const name = newTypeName.trim();
    const defaultQuantity = Number(newTypeDefaultQuantity);
    if (!name) return;
    if (!Number.isFinite(defaultQuantity) || defaultQuantity < 0) {
      setError("Giá trị mặc định phải từ 0 trở lên.");
      return;
    }
    setTypeBusy(true);
    setError("");
    const result = await supabase
      .from("debt_items")
      .insert({ name, default_quantity: defaultQuantity })
      .select("id,name,default_quantity")
      .single();
    setTypeBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    const item = result.data as DebtItem;
    setDebtTypes((items) =>
      [...items.filter((current) => current.id !== item.id), item].sort(
        (a, b) => a.name.localeCompare(b.name, "vi"),
      ),
    );
    setDebtItems((items) =>
      items.includes(item.name)
        ? items
        : [...items, item.name].sort((a, b) => a.localeCompare(b, "vi")),
    );
    if (typeof createTypeSource === "object") {
      setEntryRows((current) =>
        current.map((row) =>
          row.key === createTypeSource.rowKey
            ? {
                ...row,
                itemId: item.id,
                quantity: String(item.default_quantity),
              }
            : row,
        ),
      );
      window.requestAnimationFrame(() =>
        focusEntryField(`debt-entry-quantity-${createTypeSource.rowKey}`),
      );
    } else {
      setFilterItem(item.name);
      setPage(0);
    }
    setCreateTypeSource(null);
    toast.success("Đã tạo loại nợ.");
  }

  async function saveDebtType(item: DebtItem) {
    const name = (typeDrafts[item.id] ?? item.name).trim();
    const defaultQuantity = Number(
      typeQuantityDrafts[item.id] ?? String(item.default_quantity),
    );
    if (!name) {
      setError("Tên loại nợ không được để trống.");
      return;
    }
    if (!Number.isFinite(defaultQuantity) || defaultQuantity < 0) {
      setError("Giá trị mặc định phải từ 0 trở lên.");
      return;
    }
    if (savingTypeId) return;
    if (name === item.name && defaultQuantity === item.default_quantity) return;
    setSavingTypeId(item.id);
    setError("");
    const result = await supabase.rpc("update_debt_item", {
      p_item_id: item.id,
      p_name: name,
      p_default_quantity: defaultQuantity,
    });
    setSavingTypeId(null);
    if (result.error) {
      setError(result.error.message);
      setTypeDrafts((drafts) => ({ ...drafts, [item.id]: item.name }));
      setTypeQuantityDrafts((drafts) => ({
        ...drafts,
        [item.id]: String(item.default_quantity),
      }));
      return;
    }
    setDebtTypes((items) =>
      items
        .map((current) =>
          current.id === item.id
            ? { ...current, name, default_quantity: defaultQuantity }
            : current,
        )
        .sort((a, b) => a.name.localeCompare(b.name, "vi")),
    );
    setDebtItems((items) =>
      Array.from(
        new Set(
          items.map((current) => (current === item.name ? name : current)),
        ),
      ).sort((a, b) => a.localeCompare(b, "vi")),
    );
    if (filterItem === item.name) setFilterItem(name);
    setTypeDrafts((drafts) => {
      const next = { ...drafts };
      delete next[item.id];
      return next;
    });
    setTypeQuantityDrafts((drafts) => {
      const next = { ...drafts };
      delete next[item.id];
      return next;
    });
    setRevision((current) => current + 1);
    toast.success("Đã cập nhật loại nợ.");
  }

  function requestDeleteDebtType(item: DebtItem) {
    confirmAction.current = async () => {
      setTypeBusy(true);
      setError("");
      const result = await supabase
        .from("debt_items")
        .delete()
        .eq("id", item.id);
      setTypeBusy(false);
      if (result.error) {
        setError(result.error.message);
        return;
      }
      setDebtTypes((items) =>
        items.filter((current) => current.id !== item.id),
      );
      setTypeDrafts((drafts) => {
        const next = { ...drafts };
        delete next[item.id];
        return next;
      });
      setTypeQuantityDrafts((drafts) => {
        const next = { ...drafts };
        delete next[item.id];
        return next;
      });
      setEntryRows((current) =>
        current.map((row) =>
          row.itemId === item.id ? { ...row, itemId: "", quantity: "" } : row,
        ),
      );
      if (filterItem === item.name) setFilterItem("");
      setRevision((current) => current + 1);
      toast.success("Đã xóa loại nợ. Các khoản nợ cũ vẫn được lưu.");
    };
    setConfirmRequest({
      title: "Xóa loại nợ?",
      message: `Xóa “${item.name}” khỏi danh sách chọn? Tên này vẫn được giữ trong các khoản nợ đã ghi.`,
      confirmLabel: "Xóa loại nợ",
    });
  }

  function focusEntryCustomer(key: string) {
    document
      .getElementById(`debt-entry-customer-${key}`)
      ?.querySelector<HTMLInputElement>("input")
      ?.focus();
  }

  function focusEntryField(id: string) {
    document.getElementById(id)?.focus();
  }

  function addEntryRow() {
    const row = createDebtEntryDraft();
    setEntryRows((current) => [...current, row]);
    window.requestAnimationFrame(() => focusEntryCustomer(row.key));
  }

  async function submitDebtEntries(transactionType: "debt" | "repayment") {
    if (!canCreate || busy || !debtEntryMode) return;
    setEntryError("");
    if (!entryRows.length) {
      setEntryError("Hãy thêm ít nhất một dòng giao dịch.");
      return;
    }
    if (debtEntryMode === "single" && !entryDate) {
      setEntryError("Vui lòng chọn ngày nợ.");
      return;
    }
    const entries: {
      customer_id: string;
      debt_item: string;
      debt_item_id: string;
      quantity: number;
      debt_date: string;
      transaction_type: "debt" | "repayment";
    }[] = [];
    for (let index = 0; index < entryRows.length; index += 1) {
      const row = entryRows[index];
      const item = debtTypes.find((current) => current.id === row.itemId);
      const amount = Number(row.quantity);
      if (!row.customer.id) {
        setEntryError(`Dòng ${index + 1}: hãy chọn khách hàng.`);
        focusEntryCustomer(row.key);
        return;
      }
      if (!item) {
        setEntryError(`Dòng ${index + 1}: hãy chọn loại nợ.`);
        focusEntryField(`debt-entry-type-${row.key}`);
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        setEntryError(`Dòng ${index + 1}: số lượng phải lớn hơn 0.`);
        focusEntryField(`debt-entry-quantity-${row.key}`);
        return;
      }
      entries.push({
        customer_id: row.customer.id,
        debt_item: item.name,
        debt_item_id: item.id,
        quantity: amount,
        debt_date: entryDate || todayLocal(),
        transaction_type: transactionType,
      });
    }

    setBusy(true);
    try {
      const result = await supabase.from("debts").insert(entries);
      if (result.error) throw result.error;
      setDebtEntryMode(null);
      setEntryRows([]);
      setPage(0);
      setRevision((current) => current + 1);
      toast.success(
        transactionType === "repayment"
          ? `Đã ghi nhận ${entries.length} giao dịch trả nợ.`
          : `Đã thêm ${entries.length} khoản nợ.`,
      );
    } catch (caught) {
      setEntryError(
        caught instanceof Error
          ? caught.message
          : "Không lưu được giao dịch công nợ.",
      );
    } finally {
      setBusy(false);
    }
  }

  function editRow(row: DebtRow, transaction: DebtTransaction) {
    setEditing(transaction);
    setEditingContext(row);
    setEditCustomer({
      id: row.customer_id,
      name: row.customer_name,
      phone: "",
      address: "",
    });
    setEditItem(row.debt_item_id ?? row.debt_item);
    setEditQuantity(String(transaction.quantity));
    setEditDebtDate(transaction.debt_date);
    setEditTransactionType(transaction.transaction_type);
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !editingContext || busy) return;
    const amount = Number(editQuantity);
    if (!editCustomer.id || !editItem.trim()) {
      setError("Vui lòng chọn khách hàng và loại nợ.");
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
    const item = debtTypes.find((current) => current.id === editItem);
    const values = {
      customer_id: editCustomer.id,
      debt_item_id: item?.id ?? editingContext.debt_item_id,
      debt_item: item?.name ?? editingContext.debt_item,
      quantity: amount,
      debt_date: editDebtDate,
      transaction_type: editTransactionType,
      legacy_paid_debt_id: null,
    };
    try {
      const result = await supabase
        .from("debts")
        .update(values)
        .eq("id", editing.id);
      if (result.error) throw result.error;
      setEditing(null);
      setEditingContext(null);
      setViewingDebt(null);
      setRevision((current) => current + 1);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Không cập nhật được giao dịch.",
      );
    } finally {
      setBusy(false);
    }
  }

  function requestDeleteTransaction(row: DebtRow, transaction: DebtTransaction) {
    confirmAction.current = async () => {
      setBusyRowId(transaction.id);
      setError("");
      const result = await supabase
        .from("debts")
        .delete()
        .eq("id", transaction.id);
      setBusyRowId(null);
      if (result.error) {
        setError(result.error.message);
        return;
      }
      if (detailModal.id === transaction.id) closeDebtDetail();
      else setViewingDebt(null);
      setRevision((current) => current + 1);
    };
    setConfirmRequest({
      title: "Xóa giao dịch công nợ?",
      message: `Xóa giao dịch ${transaction.transaction_type === "debt" ? "thêm nợ" : "trả nợ"} ${formatQuantity(transaction.quantity)} của ${row.customer_name} (${row.debt_item})?`,
      confirmLabel: "Xóa giao dịch",
    });
  }

  const columns: DataColumn<DebtRow>[] = [
    {
      key: "customer_name",
      label: "Khách hàng",
      value: (row) => row.customer_name,
      total: showSummaryRow ? <strong>Tổng</strong> : undefined,
      render: (row) => row.customer_name,
    },
    {
      key: "debt_item",
      label: "Loại nợ",
      value: (row) => row.debt_item,
      render: (row) => row.debt_item,
    },
    {
      key: "quantity",
      label: "Số dư",
      value: (row) => row.quantity,
      align: "right",
      total: showSummaryRow ? formatQuantity(displayedQuantity) : undefined,
      render: (row) => formatQuantity(row.quantity),
    },
    {
      key: "debt_date",
      label: "Lần thêm nợ gần nhất",
      value: (row) => row.debt_date,
      render: (row) => formatDebtDate(row.debt_date),
    },
    {
      key: "status",
      label: "Trạng thái",
      sortable: false,
      value: (row) => (row.quantity > 0 ? "unpaid" : "paid"),
      render: (row) => (
        <StatusBadge status={row.quantity > 0 ? "unpaid" : "paid"}>
          {row.quantity > 0 ? "Đang nợ" : "Đã trả"}
        </StatusBadge>
      ),
    },
    {
      key: "paid_date",
      label: "Ngày trả gần nhất",
      value: (row) => row.paid_date ?? "",
      render: (row) => formatDebtDate(row.paid_date),
    },
    ...(canRead || canUpdate || canDelete
      ? [
          {
            key: "actions",
            label: "Thao tác",
            hideable: false,
            sortable: false,
            draggable: false,
            render: (row: DebtRow) => (
              <AppButton
                variant="ghost"
                type="button"
                aria-label={`Xem lịch sử công nợ ${row.debt_item} của ${row.customer_name}`}
                onClick={() => detailModal.open(row.id)}
              >
                <Clock3 size={16} />
              </AppButton>
            ),
          },
        ]
      : []),
  ];

  const debtExportGroups: DataExportFieldGroup[] = [
    {
      key: "debt",
      label: "Khoản nợ",
      fields: columns
        .filter((column) => column.key !== "actions")
        .map((column) => ({ key: column.key, label: column.label })),
    },
  ];

  const loadAllFilteredDebts = useStableCallback(async () => {
    const allRows: DebtRow[] = [];
    let offset = 0;
    let totalRows = 0;
    do {
      const result = await supabase.rpc("search_debts", {
        p_query: debouncedQuery.trim(),
        p_status: status,
        p_customer_id: filterCustomer.id || null,
        p_item: filterItem || null,
        p_from: dateRange.from || null,
        p_to: dateRange.to || null,
        p_limit: 100,
        p_offset: offset,
        p_sort: sort.key,
        p_direction: sort.direction,
      });
      if (result.error) throw result.error;
      const batch = (result.data ?? []) as DebtRow[];
      totalRows = Number(batch[0]?.total_rows ?? 0);
      if (!batch.length) break;
      allRows.push(...batch);
      offset += batch.length;
    } while (offset < totalRows);
    return allRows;
  });

  const exportDebts = useStableCallback(
    async (selectedKeys: string[], overview: boolean) => {
      if (exportBusy || !canViewRows) return;
      const exportColumns = columns
        .filter(
          (column) =>
            column.key !== "actions" &&
            selectedKeys.includes(column.key) &&
            Boolean(column.value),
        )
        .map((column) => ({
          key: column.key,
          label: column.label,
          read: (row: DebtRow) => {
            if (column.key === "debt_date" || column.key === "paid_date")
              return formatDebtDate(String(column.value?.(row) ?? ""));
            if (column.key === "status")
              return row.quantity > 0 ? "Đang nợ" : "Đã trả";
            if (column.key === "quantity") return formatQuantity(row.quantity);
            return column.value?.(row) ?? "";
          },
        }));
      if (!exportColumns.length) {
        toast.error("Hãy chọn ít nhất một cột để xuất.");
        return;
      }

      setExportBusy(true);
      setExportError("");
      try {
        const debtRows = await loadAllFilteredDebts();
        downloadCsvFile(
          `cong-no-${overview ? "tong-quan" : "chi-tiet"}.csv`,
          createCsv(exportColumns, debtRows),
        );
        setDetailExportOpen(false);
        toast.success(`Đã xuất ${debtRows.length} khoản nợ.`);
      } catch (caught) {
        const message =
          caught instanceof Error
            ? caught.message
            : "Không xuất được danh sách nợ.";
        setExportError(message);
        toast.error(message);
      } finally {
        setExportBusy(false);
      }
    },
  );

  const handleExportOverview = useStableCallback(() => {
    void exportDebts(
      visibleColumnKeys.filter((key) => key !== "actions"),
      true,
    );
  });
  const handleOpenDetailExport = useStableCallback(() => {
    setExportError("");
    setDetailExportOpen(true);
  });
  const handleCloseDetailExport = useStableCallback(() =>
    setDetailExportOpen(false),
  );
  const handleExportDetails = useStableCallback((selectedKeys: string[]) =>
    exportDebts(selectedKeys, false),
  );

  const emptyMessage =
    !canList && canReport && !summaryFiltersComplete
      ? "Chọn khách hàng và loại nợ để xem báo cáo."
      : !canViewRows
        ? "Bạn có quyền thêm khoản nợ nhưng chưa được cấp quyền xem danh sách."
        : "Không tìm thấy khoản nợ phù hợp.";

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Công nợ</h1>
          <p>Gộp số dư theo khách hàng và loại nợ, kèm lịch sử giao dịch.</p>
        </div>
        <div className="debt-heading-actions">
          {canCreate && (
            <div className="debt-add-menu-wrap" ref={addMenuRef}>
              <AppButton
                variant="primary"
                type="button"
                aria-expanded={addMenuOpen}
                aria-haspopup="menu"
                onClick={() => {
                  const nextOpen = !addMenuOpen;
                  setAddMenuOpen(nextOpen);
                  if (nextOpen)
                    window.requestAnimationFrame(() =>
                      document.getElementById("debt-add-single")?.focus(),
                    );
                }}
              >
                <Plus size={16} aria-hidden="true" />
                Thêm
                <ChevronDown size={15} aria-hidden="true" />
              </AppButton>
              {addMenuOpen && (
                <div
                  className="debt-add-menu"
                  role="menu"
                  aria-label="Thêm công nợ"
                  onKeyDown={(event) => {
                    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                    event.preventDefault();
                    const items = Array.from(
                      event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='menuitem']"),
                    );
                    const index = items.indexOf(document.activeElement as HTMLButtonElement);
                    const nextIndex =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? items.length - 1
                          : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                    items[nextIndex]?.focus();
                  }}
                >
                  <AppButton
                    id="debt-add-single"
                    variant="ghost"
                    type="button"
                    role="menuitem"
                    onClick={() => openDebtEntry("single")}
                  >
                    Thêm công nợ
                  </AppButton>
                  <AppButton
                    variant="ghost"
                    type="button"
                    role="menuitem"
                    onClick={() => openDebtEntry("multi")}
                  >
                    Thêm nhiều
                  </AppButton>
                </div>
              )}
            </div>
          )}
          {canViewRows && (
            <DataExportMenu
              disabled={
                loading || !dateRangeReady || visibleColumnKeys.length === 0
              }
              busy={exportBusy}
              onOverview={handleExportOverview}
              onDetails={handleOpenDetailExport}
            />
          )}
        </div>
      </div>
      <div className="customer-table-workspace debt-workspace">
        <FilterPanel
          ariaLabel="Bộ lọc công nợ"
          className="debt-filter-panel"
          icon={<Boxes size={17} />}
        >
          <label className="form-label">
            Khoảng ngày nợ
            <DateRangeInput
              ariaLabel="Lọc khoảng ngày nợ"
              start={dateRange.from}
              end={dateRange.to}
              onChange={(from, to) => {
                setDateRange({ from, to });
                setPage(0);
              }}
            />
          </label>
          <div className="form-label">
            Khách hàng
            <CustomerPicker
              searchOnly
              searchLabel="Khách hàng"
              showInputLabel={false}
              showSearchIcon={false}
              placeholder="Tìm khách hàng"
              value={filterCustomer}
              onChange={(value) => {
                setFilterCustomer(value);
                setPage(0);
              }}
              disabled={false}
            />
          </div>
          <div className="form-label">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                // marginBottom: 5,
              }}
            >
              <label htmlFor="debt-filter-item">Loại nợ</label>
              {(canUpdate || canDelete) && (
                <AppButton
                  variant="ghost"
                  type="button"
                  aria-label="Quản lý loại nợ"
                  title="Quản lý loại nợ"
                  style={{
                    color: "var(--primary)",
                    minHeight: 19,
                    padding: "3px",
                    borderRadius: "var(--radius-sm)",
                  }}
                  onClick={() => setTypeManagerOpen(true)}
                >
                  <Settings2 size={12} style={{ width: 12, height: 12 }} />
                </AppButton>
              )}
            </div>
            <AppSelect
              id="debt-filter-item"
              ariaLabel="Lọc theo loại nợ"
              options={itemOptions}
              value={filterItem || allDebtItemsOption}
              onChange={(value) => {
                if (value === createDebtItemOption) {
                  openCreateType("filter");
                  return;
                }
                setFilterItem(value === allDebtItemsOption ? "" : value);
                setPage(0);
              }}
              placeholder="Tất cả loại nợ"
              isSearchable
              showSearchIcon={false}
            />
          </div>
          {canReport && (
            <p className="muted debt-summary-hint">
              Số dư được tổng hợp theo từng khách hàng và loại nợ.
            </p>
          )}
          <div className="form-label">
            <label htmlFor="debt-search">Tìm khoản nợ</label>
            <SearchInputField
              id="debt-search"
              showSearchIcon={false}
              aria-label="Tìm theo khách hàng hoặc loại nợ"
              placeholder="Khách hàng hoặc loại nợ"
              value={queryDraft}
              onChange={setQueryDraft}
              onSubmit={(value) => {
                setQuery(value.trim());
                setPage(0);
              }}
            />
          </div>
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
        </FilterPanel>
        <div className="debt-results">
          {error && !detailModal.id && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          {loading ? (
            <LoadingSkeleton rows={6} />
          ) : (
            <section className="card table-wrap">
              <MobileTableToolbarMetrics
                metrics={[{ label: "Nhóm công nợ", value: displayedTotal }]}
              />
              <DataTable
                refreshing={refreshing}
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
                showSummaryRow={showSummaryRow}
                empty={emptyMessage}
                toolbarSummary={
                  <span>
                    Nhóm công nợ: <b>{displayedTotal}</b>
                  </span>
                }
                columns={columns}
                onVisibleColumnsChange={setVisibleColumnKeys}
                onRowClick={
                  canRead || canUpdate || canDelete || canReport
                    ? (row) => detailModal.open(row.id)
                    : undefined
                }
                activeRowId={detailModal.activeId}
              />
              <AppPagination
                page={page}
                pageSize={pageSize}
                totalRows={displayedTotal}
                onPageChange={setPage}
              />
            </section>
          )}
        </div>
      </div>
      {detailExportOpen && (
        <DataExportFieldModal
          title="Tùy chọn cột xuất công nợ"
          groups={debtExportGroups}
          defaultSelectedKeys={debtExportGroups.flatMap((group) =>
            group.fields.map((field) => field.key),
          )}
          busy={exportBusy}
          error={exportError}
          onCancel={handleCloseDetailExport}
          onExport={handleExportDetails}
        />
      )}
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
      {debtEntryMode && (
        <ModalLayer
          className="modal-backdrop"
          onEscape={() => {
            if (!busy) {
              setDebtEntryMode(null);
              setEntryError("");
            }
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setDebtEntryMode(null);
              setEntryError("");
            }
          }}
        >
          <form
            className={`modal card debt-entry-modal ${debtEntryMode === "multi" ? "debt-entry-modal--multi" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="debt-entry-title"
            onSubmit={(event) => event.preventDefault()}
            onKeyDownCapture={(event) => {
              const target = event.target;
              if (
                event.key !== "Enter" ||
                !(target instanceof HTMLElement) ||
                !target.closest(".app-select") ||
                document.querySelector(".app-select__menu")
              ) return;
              const targetId = target.id;
              if (!targetId.startsWith("debt-entry-type-")) return;
              event.preventDefault();
              focusEntryField(
                `debt-entry-quantity-${targetId.slice("debt-entry-type-".length)}`,
              );
            }}
          >
            <div className="modal-title">
              <h2 id="debt-entry-title">
                {debtEntryMode === "multi" ? "Thêm nhiều công nợ" : "Thêm công nợ"}
              </h2>
              <AppButton
                variant="ghost"
                type="button"
                aria-label="Đóng biểu mẫu công nợ"
                disabled={busy}
                onClick={() => {
                  setDebtEntryMode(null);
                  setEntryError("");
                }}
              >
                <X size={16} />
              </AppButton>
            </div>
            <div className="debt-entry-rows">
              {entryRows.map((row, index) => (
                <div className="debt-entry-row" key={row.key}>
                  {debtEntryMode === "multi" && (
                    <div className="debt-entry-row-heading">
                      <strong>Dòng {index + 1}</strong>
                      {entryRows.length > 1 && (
                        <AppButton
                          variant="ghost"
                          type="button"
                          aria-label={`Xóa dòng ${index + 1}`}
                          disabled={busy}
                          onClick={() =>
                            setEntryRows((current) =>
                              current.filter((item) => item.key !== row.key),
                            )
                          }
                        >
                          <X size={15} />
                        </AppButton>
                      )}
                    </div>
                  )}
                  <label className="form-label debt-entry-customer">
                    Tên khách hàng
                    <div id={`debt-entry-customer-${row.key}`}>
                      <CustomerPicker
                        searchOnly
                        searchLabel="Tên khách hàng"
                        showInputLabel={false}
                        showSearchIcon={false}
                        placeholder="Tìm khách hàng"
                        value={row.customer}
                        onChange={(customer) =>
                          setEntryRows((current) =>
                            current.map((item) =>
                              item.key === row.key ? { ...item, customer } : item,
                            ),
                          )
                        }
                        onEnter={() =>
                          focusEntryField(`debt-entry-type-${row.key}`)
                        }
                        disabled={busy}
                      />
                    </div>
                  </label>
                  <label className="form-label debt-entry-type">
                    Loại nợ
                    <AppSelect
                      id={`debt-entry-type-${row.key}`}
                      ariaLabel={`Loại nợ dòng ${index + 1}`}
                      options={[
                        ...(canCreate
                          ? [{
                              value: createDebtItemOption,
                              label: "Tạo loại nợ mới…",
                              appearance: "primary" as const,
                            }]
                          : []),
                        ...debtTypes.map((item) => ({
                          value: item.id,
                          label: item.name,
                        })),
                      ]}
                      value={row.itemId}
                      onChange={(value) => {
                        if (value === createDebtItemOption) {
                          openCreateType({ rowKey: row.key });
                          return;
                        }
                        const item = debtTypes.find((candidate) => candidate.id === value);
                        setEntryRows((current) =>
                          current.map((entry) =>
                            entry.key === row.key
                              ? {
                                  ...entry,
                                  itemId: value,
                                  quantity: item ? String(item.default_quantity) : "",
                                }
                              : entry,
                          ),
                        );
                        window.requestAnimationFrame(() =>
                          focusEntryField(`debt-entry-quantity-${row.key}`),
                        );
                      }}
                      placeholder="Chọn loại nợ"
                      isSearchable
                      showSearchIcon={false}
                      isDisabled={busy}
                    />
                  </label>
                  <label className="form-label debt-entry-quantity">
                    Số lượng nợ
                    <NumberInputField
                      id={`debt-entry-quantity-${row.key}`}
                      ariaLabel={`Số lượng nợ dòng ${index + 1}`}
                      value={row.quantity}
                      min={0}
                      step={0.001}
                      disabled={busy}
                      onChange={(quantity) =>
                        setEntryRows((current) =>
                          current.map((item) =>
                            item.key === row.key ? { ...item, quantity } : item,
                          ),
                        )
                      }
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        if (debtEntryMode === "single") {
                          focusEntryField("debt-entry-date");
                          return;
                        }
                        const nextRow = entryRows[index + 1];
                        if (nextRow) focusEntryCustomer(nextRow.key);
                        else addEntryRow();
                      }}
                    />
                  </label>
                </div>
              ))}
            </div>
            {debtEntryMode === "single" ? (
              <label className="form-label debt-entry-date">
                Ngày nợ
                <AppInput
                  id="debt-entry-date"
                  className="field"
                  type="date"
                  required
                  value={entryDate}
                  onChange={(event) => setEntryDate(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      focusEntryField("debt-entry-submit-debt");
                    }
                  }}
                />
              </label>
            ) : (
              <AppButton
                id="debt-entry-add-row"
                variant="secondary"
                type="button"
                disabled={busy}
                onClick={addEntryRow}
              >
                <Plus size={15} aria-hidden="true" /> Thêm dòng
              </AppButton>
            )}
            {entryError && (
              <div className="alert" role="alert">
                {entryError}
              </div>
            )}
            <div className="form-actions debt-entry-actions">
              <AppButton
                variant="primary"
                type="button"
                disabled={busy}
                onClick={() => void submitDebtEntries("repayment")}
              >
                {busy ? "Đang lưu…" : "Trả nợ"}
              </AppButton>
              <AppButton
                id="debt-entry-submit-debt"
                variant="primary"
                type="button"
                disabled={busy}
                onClick={() => void submitDebtEntries("debt")}
              >
                {busy ? "Đang lưu…" : "Thêm nợ"}
              </AppButton>
              <AppButton
                variant="secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  setDebtEntryMode(null);
                  setEntryError("");
                }}
              >
                Hủy
              </AppButton>
            </div>
          </form>
        </ModalLayer>
      )}
      <EntityDetailModal
        open={Boolean(detailModal.id && activeViewingDebt)}
        onClose={closeDebtDetail}
        panelClassName="activity-linked-record-modal"
        ariaLabel="Chi tiết số dư và lịch sử công nợ"
      >
        {activeViewingDebt && (
          <>
            <div className="modal-title">
              <h2 id="activity-debt-detail-title">Lịch sử công nợ</h2>
              <div style={{ display: "flex", alignItems: "center" }}>
                <AppButton
                  variant="ghost"
                  type="button"
                  className="mobile-dialog-close"
                  aria-label="Đóng chi tiết khoản nợ"
                  iconLeft={<X aria-hidden="true" />}
                  onClick={closeDebtDetail}
                />
              </div>
            </div>
            <dl className="activity-linked-record-fields">
              <div>
                <dt>Khách hàng</dt>
                <dd>{activeViewingDebt.customer_name || "—"}</dd>
              </div>
              <div>
                <dt>Nội dung nợ</dt>
                <dd>{activeViewingDebt.debt_item}</dd>
              </div>
              <div>
                <dt>Tổng nợ</dt>
                <dd>{formatQuantity(activeViewingDebt.total_debt)}</dd>
              </div>
              <div>
                <dt>Đã trả</dt>
                <dd>{formatQuantity(activeViewingDebt.total_paid)}</dd>
              </div>
              <div>
                <dt>Số dư</dt>
                <dd><strong>{formatQuantity(activeViewingDebt.total_quantity)}</strong></dd>
              </div>
            </dl>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <h3 className="debt-history-heading">Giao dịch</h3>
            {activeViewingDebt.transactions.length ? (
              <ol className="debt-transaction-list">
                {activeViewingDebt.transactions.map((transaction) => (
                  <li key={transaction.id} className="debt-transaction-item">
                    <div className="debt-transaction-copy">
                      <strong>
                        {transaction.transaction_type === "debt" ? "Thêm nợ" : "Trả nợ"}
                      </strong>
                      <span>{formatDebtDate(transaction.debt_date)}</span>
                    </div>
                    <strong className={transaction.transaction_type === "debt" ? "debt-transaction-plus" : "debt-transaction-minus"}>
                      {transaction.transaction_type === "debt" ? "+" : "−"}
                      {formatQuantity(transaction.quantity)}
                    </strong>
                    <div className="debt-transaction-actions">
                      {canUpdate && (
                        <AppButton
                          variant="ghost"
                          type="button"
                          aria-label={`Sửa giao dịch ${transaction.transaction_type === "debt" ? "thêm nợ" : "trả nợ"} ${formatQuantity(transaction.quantity)}`}
                          disabled={busyRowId === transaction.id}
                          onClick={() => editRow(activeViewingDebt, transaction)}
                        >
                          <Pencil size={15} />
                        </AppButton>
                      )}
                      {canDelete && (
                        <AppButton
                          variant="danger"
                          type="button"
                          aria-label={`Xóa giao dịch công nợ ${formatQuantity(transaction.quantity)}`}
                          disabled={busyRowId === transaction.id}
                          onClick={() => requestDeleteTransaction(activeViewingDebt, transaction)}
                        >
                          <Trash2 size={15} />
                        </AppButton>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">Chưa có giao dịch.</p>
            )}
          </>
        )}
      </EntityDetailModal>
      <EntityDetailModal
        open={Boolean(detailModal.id && !activeViewingDebt)}
        onClose={closeDebtDetail}
        panelClassName="activity-linked-record-modal"
        ariaLabel="Chi tiết số dư và lịch sử công nợ"
      >
        <div className="entity-detail-loading">
          {!(canRead || canUpdate || canDelete || canReport)
            ? "Tài khoản không có quyền xem lịch sử công nợ này."
            : detailLoading
              ? "Đang tải lịch sử công nợ…"
              : detailModal.id && detailLoadError?.id === detailModal.id
                ? detailLoadError.message
                : "Không tìm thấy công nợ hoặc không có quyền xem."}
        </div>
      </EntityDetailModal>
      {editing && (
        <ModalLayer
          className="modal-backdrop"
          onEscape={() => {
            if (!busy) {
              setEditing(null);
              setEditingContext(null);
            }
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setEditing(null);
              setEditingContext(null);
            }
          }}
        >
          <form
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-label="Sửa giao dịch công nợ"
            onSubmit={(event) => void saveEdit(event)}
          >
            <div className="modal-title">
              <h2>Sửa giao dịch công nợ</h2>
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
                Loại nợ
                <AppSelect
                  ariaLabel="Loại nợ khoản nợ đang sửa"
                  options={editItemOptions}
                  value={editItem}
                  onChange={setEditItem}
                  placeholder="Chọn loại nợ"
                  isSearchable
                  showSearchIcon={false}
                />
              </label>
              <label className="form-label">
                Loại giao dịch
                <AppSelect
                  ariaLabel="Loại giao dịch công nợ"
                  options={[
                    { value: "debt", label: "Thêm nợ" },
                    { value: "repayment", label: "Trả nợ" },
                  ]}
                  value={editTransactionType}
                  onChange={(value) =>
                    setEditTransactionType(value as "debt" | "repayment")
                  }
                />
              </label>
              <label className="form-label">
                Số lượng
                <NumberInputField
                  ariaLabel="Số lượng nợ"
                  value={editQuantity}
                  min={0}
                  step={0.001}
                  onChange={setEditQuantity}
                />
              </label>
              <label className="form-label">
                Ngày giao dịch
                <AppInput
                  className="field"
                  type="date"
                  required
                  value={editDebtDate}
                  onChange={(event) => setEditDebtDate(event.target.value)}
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
                onClick={() => {
                  setEditing(null);
                  setEditingContext(null);
                }}
              >
                Hủy
              </AppButton>
              <AppButton variant="primary" disabled={busy}>
                {busy ? "Đang lưu…" : "Lưu giao dịch"}
              </AppButton>
            </div>
          </form>
        </ModalLayer>
      )}
      {createTypeSource && (
        <ModalLayer
          className="modal-backdrop"
          onEscape={() => {
            if (!typeBusy) setCreateTypeSource(null);
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !typeBusy)
              setCreateTypeSource(null);
          }}
        >
          <form
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="debt-item-create-title"
            onSubmit={(event) => void createDebtType(event)}
          >
            <div className="modal-title">
              <h2 id="debt-item-create-title">Tạo mới loại nợ</h2>
              <AppButton
                variant="ghost"
                type="button"
                aria-label="Đóng"
                disabled={typeBusy}
                onClick={() => setCreateTypeSource(null)}
              >
                <X size={16} />
              </AppButton>
            </div>
            <label className="form-label">
              Tên loại nợ
              <AppInput
                className="field"
                autoFocus
                required
                maxLength={160}
                value={newTypeName}
                onChange={(event) => setNewTypeName(event.target.value)}
                placeholder="Nhập tên loại nợ"
              />
            </label>
            <label className="form-label">
              Giá trị mặc định
              <NumberInputField
                ariaLabel="Giá trị mặc định của loại nợ"
                value={newTypeDefaultQuantity}
                min={0}
                step={0.001}
                onChange={setNewTypeDefaultQuantity}
              />
            </label>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            <div className="form-actions">
              <AppButton
                variant="secondary"
                type="button"
                disabled={typeBusy}
                onClick={() => setCreateTypeSource(null)}
              >
                Hủy
              </AppButton>
              <AppButton variant="primary" disabled={typeBusy}>
                {typeBusy ? "Đang lưu…" : "Tạo loại nợ"}
              </AppButton>
            </div>
          </form>
        </ModalLayer>
      )}
      {typeManagerOpen && (
        <ModalLayer
          className="modal-backdrop"
          onEscape={() => {
            if (!typeBusy) setTypeManagerOpen(false);
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !typeBusy)
              setTypeManagerOpen(false);
          }}
        >
          <section
            className="modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="debt-item-manager-title"
            style={{
              width: "min(600px, 100%)",
              maxHeight: "85vh",
              overflow: "auto",
            }}
          >
            <div className="modal-title">
              <h2 id="debt-item-manager-title">Quản lý loại nợ</h2>
              <AppButton
                variant="ghost"
                type="button"
                aria-label="Đóng"
                disabled={typeBusy}
                onClick={() => setTypeManagerOpen(false)}
              >
                <X size={16} />
              </AppButton>
            </div>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            {debtTypes.length === 0 ? (
              <p className="muted">Chưa có loại nợ nào.</p>
            ) : (
              <div className="table-wrap">
                <AppTable className="debt-type-manager-table">
                  <thead>
                    <tr>
                      <th scope="col">Tên loại nợ</th>
                      <th scope="col">Giá trị mặc định</th>
                      <th scope="col" style={{ width: 180 }}>
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {debtTypes.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <AppInput
                            className="field"
                            aria-label={`Tên loại nợ ${item.name}`}
                            maxLength={160}
                            value={typeDrafts[item.id] ?? item.name}
                            disabled={!canUpdate || savingTypeId === item.id}
                            onChange={(event) =>
                              setTypeDrafts((drafts) => ({
                                ...drafts,
                                [item.id]: event.target.value,
                              }))
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                void saveDebtType(item);
                              }
                            }}
                          />
                        </td>
                        <td>
                          <AppInput
                            className="field"
                            type="number"
                            min={0}
                            step={0.001}
                            aria-label={`Giá trị mặc định loại nợ ${item.name}`}
                            value={
                              typeQuantityDrafts[item.id] ??
                              String(item.default_quantity)
                            }
                            disabled={!canUpdate || savingTypeId === item.id}
                            onChange={(event) =>
                              setTypeQuantityDrafts((drafts) => ({
                                ...drafts,
                                [item.id]: event.target.value,
                              }))
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                void saveDebtType(item);
                              }
                            }}
                          />
                        </td>
                        <td>
                          <div className="debt-type-actions">
                            {canUpdate && (
                              <AppButton
                                variant="primary"
                                type="button"
                                disabled={typeBusy || savingTypeId === item.id}
                                onClick={() => void saveDebtType(item)}
                              >
                                {savingTypeId === item.id ? "Đang lưu…" : "Lưu"}
                              </AppButton>
                            )}
                            {canDelete && (
                              <AppButton
                                variant="danger"
                                type="button"
                                aria-label={`Xóa loại nợ ${item.name}`}
                                title="Xóa loại nợ"
                                disabled={typeBusy}
                                onClick={() => requestDeleteDebtType(item)}
                              >
                                <Trash2 size={15} />
                              </AppButton>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AppTable>
              </div>
            )}
            <p className="muted" style={{ marginBottom: 0 }}>
              Giá trị mặc định sẽ được điền vào số lượng khi chọn loại nợ. Xóa
              loại nợ chỉ bỏ loại đó khỏi lựa chọn mới; lịch sử đã lưu vẫn giữ.
            </p>
          </section>
        </ModalLayer>
      )}
    </>
  );
}
