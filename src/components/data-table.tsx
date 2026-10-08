"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { FaSort, FaSortDown, FaSortUp, FaTable } from "react-icons/fa6";
import { GripVertical, MoreHorizontal } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { usePreference } from "@/lib/preferences";

export type DataColumn<T> = {
  key: string;
  label: string;
  render: (row: T) => React.ReactNode;
  value?: (row: T) => string | number | null;
  summary?: React.ReactNode;
  hideable?: boolean;
  dragDisabled?: boolean;
  sortable?: boolean;
};

function actionNodes(node: React.ReactNode): React.ReactNode[] {
  return Children.toArray(node).flatMap((child) =>
    isValidElement<{ children?: React.ReactNode }>(child) &&
    child.type === Fragment
      ? actionNodes(child.props.children)
      : child == null || typeof child === "boolean"
        ? []
        : [child],
  );
}

function ActionCell({ children }: { children: React.ReactNode }) {
  const items = actionNodes(children);
  const [open, setOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (
        triggerRef.current?.contains(event.target as Node) ||
        menuRef.current?.contains(event.target as Node)
      )
        return;
      setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("pointerdown", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);
  if (items.length <= 2) return <div className="action-list">{items}</div>;
  return (
    <div className="action-menu">
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-quiet action-menu-trigger"
        aria-label="Thêm thao tác"
        aria-expanded={open}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          const bounds = triggerRef.current?.getBoundingClientRect();
          if (bounds)
            setMenuPosition({
              top: Math.min(bounds.bottom + 4, window.innerHeight - 180),
              left: Math.max(
                8,
                Math.min(bounds.right - 168, window.innerWidth - 176),
              ),
            });
          setOpen(true);
        }}
      >
        <MoreHorizontal aria-hidden="true" />
      </button>
      {open &&
        menuPosition &&
        createPortal(
          <div
            ref={menuRef}
            className="action-menu-items"
            role="menu"
            style={{
              position: "fixed",
              top: menuPosition.top,
              left: menuPosition.left,
              right: "auto",
              width: 168,
            }}
            onClick={() => setOpen(false)}
          >
            {items.map((item, index) => (
              <div role="menuitem" key={index}>
                {item}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function DraggableHeader({
  column,
  dragging,
  sort,
  setDragging,
  setSort,
  onMove,
}: {
  column: DataColumn<unknown>;
  dragging: string | null;
  sort: { key: string; direction: "asc" | "desc" } | null;
  setDragging: (key: string | null) => void;
  setSort: (column: DataColumn<unknown>) => void;
  onMove: (source: string, target: string, edge: "before" | "after") => void;
}) {
  const ref = useRef<HTMLTableCellElement>(null);
  const [{ isDragging }, drag] = useDrag(
    () => ({
      type: "table-column",
      item: () => {
        setDragging(column.key);
        return { key: column.key };
      },
      canDrag: !column.dragDisabled,
      end: () => setDragging(null),
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [column.dragDisabled, column.key, setDragging],
  );
  const [{ isOver, edge }, drop] = useDrop(
    () => ({
      accept: "table-column",
      canDrop: () => !column.dragDisabled,
      hover: (_item: { key: string }, monitor) => {
        if (!ref.current || column.dragDisabled) return;
        const pointer = monitor.getClientOffset();
        if (pointer)
          ref.current.dataset.dropEdge =
            pointer.x <
            ref.current.getBoundingClientRect().left +
              ref.current.clientWidth / 2
              ? "before"
              : "after";
      },
      drop: (item: { key: string }) => {
        if (item.key !== column.key)
          onMove(
            item.key,
            column.key,
            ref.current?.dataset.dropEdge === "after" ? "after" : "before",
          );
      },
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }),
        edge: ref.current?.dataset.dropEdge,
      }),
    }),
    [column.dragDisabled, column.key, onMove],
  );
  const sortable = column.sortable ?? Boolean(column.value);
  const setNode = useCallback(
    (node: HTMLTableCellElement | null) => {
      ref.current = node;
      if (node) {
        if (!column.dragDisabled) {
          drop(node);
          drag(node);
        }
      }
    },
    [column.dragDisabled, drag, drop],
  );
  return (
    <th
      ref={setNode}
      aria-sort={
        sort?.key === column.key
          ? sort.direction === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
      className={[
        isDragging || dragging === column.key ? "column-dragging" : "",
        isOver ? "column-drop-target" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-drop-edge={isOver ? edge : undefined}
    >
      <span className="table-header-content">
        {!column.dragDisabled && (
          <GripVertical
            size={12}
            className="column-drag-handle"
            aria-hidden="true"
          />
        )}
        {sortable ? (
          <button
            type="button"
            className="table-sort"
            aria-label={`Sắp xếp theo ${column.label}`}
            onClick={() => setSort(column)}
          >
            {column.label}
            {sort?.key === column.key ? (
              sort.direction === "asc" ? (
                <FaSortUp className="sort-icon asc" aria-hidden="true" />
              ) : (
                <FaSortDown className="sort-icon desc" aria-hidden="true" />
              )
            ) : (
              <FaSort className="sort-icon" aria-hidden="true" />
            )}
          </button>
        ) : (
          column.label
        )}
      </span>
    </th>
  );
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  empty,
  storageKey,
  initialVisible = columns.map((column) => column.key),
  toolbarSummary,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T) => string;
  empty: React.ReactNode;
  storageKey: string;
  initialVisible?: string[];
  toolbarSummary?: React.ReactNode;
}) {
  const [sort, setSort] = usePreference<{
    key: string;
    direction: "asc" | "desc";
  } | null>(`table.${storageKey}.sort`, null);
  const [visible, setVisible] = useState(initialVisible);
  const [columnOrder, setColumnOrder] = useState<string[]>(() => [
    ...columns
      .filter((column) => column.key !== "actions")
      .map((column) => column.key),
    ...columns
      .filter((column) => column.key === "actions")
      .map((column) => column.key),
  ]);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [columnMenu, setColumnMenu] = useState(false);
  const availableColumns = columns.map((column) => column.key).join("|");
  const defaultSortColumn =
    columns.find((column) => column.value && column.key === "name") ??
    columns.find(
      (column) => column.value && /^Tên(?:\s|$)/i.test(column.label),
    );
  const defaultSortKey = defaultSortColumn?.key;
  useEffect(() => {
    if (preferencesLoaded && !sort && defaultSortKey)
      setSort({ key: defaultSortKey, direction: "asc" });
  }, [defaultSortKey, preferencesLoaded, setSort, sort]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`erp-table-columns:${storageKey}`);
      if (saved) {
        const keys = JSON.parse(saved) as string[];
        // localStorage is the persisted source of this client-side preference.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisible(
          keys.filter((key) => columns.some((column) => column.key === key)),
        );
      }
      const savedOrder = localStorage.getItem(`erp-table-order:${storageKey}`);
      if (savedOrder) {
        const keys = JSON.parse(savedOrder) as string[];
        const order = [
          ...keys.filter((key) => columns.some((column) => column.key === key)),
          ...columns
            .map((column) => column.key)
            .filter((key) => !keys.includes(key)),
        ];
        setColumnOrder([
          ...order.filter((key) => key !== "actions"),
          ...order.filter((key) => key === "actions"),
        ]);
      }
    } catch {
      /* Ignore invalid local preferences. */
    }
    setPreferencesLoaded(true);
    // The table's data key and column definitions identify its preference namespace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableColumns, storageKey]);
  useEffect(() => {
    if (preferencesLoaded)
      localStorage.setItem(
        `erp-table-columns:${storageKey}`,
        JSON.stringify(visible),
      );
  }, [preferencesLoaded, storageKey, visible]);
  useEffect(() => {
    if (preferencesLoaded)
      localStorage.setItem(
        `erp-table-order:${storageKey}`,
        JSON.stringify(columnOrder),
      );
  }, [columnOrder, preferencesLoaded, storageKey]);
  const displayColumns = columnOrder
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is DataColumn<T> =>
      Boolean(column && visible.includes(column.key)),
    )
    .map((column) =>
      column.key === "actions" ? { ...column, dragDisabled: true } : column,
    );
  function moveColumn(
    source: string,
    target: string,
    edge: "before" | "after",
  ) {
    if (
      source === target ||
      columns.find((column) => column.key === source)?.dragDisabled ||
      columns.find((column) => column.key === target)?.dragDisabled
    )
      return;
    setColumnOrder((current) => {
      const order = [...current];
      const from = order.indexOf(source);
      if (from < 0 || !order.includes(target)) return current;
      order.splice(from, 1);
      const to = order.indexOf(target);
      order.splice(to + (edge === "after" ? 1 : 0), 0, source);
      return order;
    });
  }
  const onMoveColumn = (
    source: string,
    target: string,
    edge: "before" | "after",
  ) => moveColumn(source, target, edge);
  const onSortColumn = (column: DataColumn<unknown>) =>
    setSort((current) => ({
      key: column.key,
      direction:
        current?.key === column.key && current.direction === "asc"
          ? "desc"
          : "asc",
    }));
  const ordered = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.value) return rows;
    return [...rows].sort((a, b) => {
      const left = column.value!(a);
      const right = column.value!(b);
      const comparison =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left ?? "").localeCompare(String(right ?? ""), "vi", {
              numeric: true,
              sensitivity: "base",
            });
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [columns, rows, sort]);
  const hasVisibleSummary = displayColumns.some(
    (column) => column.summary !== undefined,
  );
  return (
    <>
      <div className="data-table-tools">
        {toolbarSummary !== undefined && (
          <div className="table-tools-summary">{toolbarSummary}</div>
        )}
        <div className="data-table-tools-actions">
          <button
            type="button"
            className="btn btn-outline"
            aria-expanded={columnMenu}
            onClick={() => setColumnMenu((value) => !value)}
          >
            <FaTable /> Cột
          </button>
          {columnMenu && (
            <div className="column-menu" role="group" aria-label="Hiện cột">
              <b>Hiện cột</b>
              {columns
                .filter((column) => column.hideable !== false)
                .map((column) => (
                  <label key={column.key}>
                    <input
                      type="checkbox"
                      checked={visible.includes(column.key)}
                      onChange={(event) =>
                        setVisible((current) =>
                          event.target.checked
                            ? [...current, column.key]
                            : current.filter((key) => key !== column.key),
                        )
                      }
                    />
                    {column.label}
                  </label>
                ))}
            </div>
          )}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            {displayColumns.map((column) => (
              <DraggableHeader
                key={column.key}
                column={column as DataColumn<unknown>}
                dragging={draggedColumn}
                setDragging={setDraggedColumn}
                sort={sort}
                setSort={onSortColumn}
                onMove={onMoveColumn}
              />
            ))}
          </tr>
          <tr className="table-summary-row">
            {displayColumns.length === 0 ? (
              <th>Tổng trang ({ordered.length})</th>
            ) : (
              displayColumns.map((column, index) => (
                <th key={column.key}>
                  {column.summary ??
                    (!hasVisibleSummary && index === 0
                      ? `Tổng trang (${ordered.length})`
                      : "")}
                </th>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {ordered.map((row) => (
            <tr key={rowKey(row)}>
              {displayColumns.map((column) => (
                <td key={column.key}>
                  {column.key === "actions" ? (
                    <ActionCell>{column.render(row)}</ActionCell>
                  ) : (
                    column.render(row)
                  )}
                </td>
              ))}
            </tr>
          ))}
          {ordered.length === 0 && (
            <tr>
              <td
                colSpan={displayColumns.length || 1}
                className="muted"
                style={{ textAlign: "center", padding: 35 }}
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
