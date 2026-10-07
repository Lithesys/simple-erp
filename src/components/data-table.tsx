'use client';

import { useEffect, useMemo, useState } from 'react';
import { FaSort, FaTable } from 'react-icons/fa6';
import { GripVertical } from 'lucide-react';
import { usePreference } from '@/lib/preferences';

export type DataColumn<T> = { key: string; label: string; render: (row: T) => React.ReactNode; value?: (row: T) => string | number | null; hideable?: boolean };

export function DataTable<T>({ rows, columns, rowKey, empty, storageKey, initialVisible = columns.map((column) => column.key) }: {
  rows: T[]; columns: DataColumn<T>[]; rowKey: (row: T) => string; empty: React.ReactNode; storageKey: string; initialVisible?: string[];
}) {
  const [sort, setSort] = usePreference<{ key: string; direction: 'asc' | 'desc' } | null>(`table.${storageKey}.sort`, null);
  const [visible, setVisible] = useState(initialVisible);
  const [columnOrder, setColumnOrder] = useState<string[]>(columns.map((column) => column.key));
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [columnMenu, setColumnMenu] = useState(false);
  const availableColumns = columns.map((column) => column.key).join('|');
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`erp-table-columns:${storageKey}`);
      if (saved) {
        const keys = JSON.parse(saved) as string[];
        // localStorage is the persisted source of this client-side preference.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisible(keys.filter((key) => columns.some((column) => column.key === key)));
      }
      const savedOrder = localStorage.getItem(`erp-table-order:${storageKey}`);
      if (savedOrder) {
        const keys = JSON.parse(savedOrder) as string[];
        setColumnOrder([...keys.filter((key) => columns.some((column) => column.key === key)), ...columns.map((column) => column.key).filter((key) => !keys.includes(key))]);
      }
    } catch { /* Ignore invalid local preferences. */ }
    setPreferencesLoaded(true);
  // The table's data key and column definitions identify its preference namespace.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableColumns, storageKey]);
  useEffect(() => {
    if (preferencesLoaded) localStorage.setItem(`erp-table-columns:${storageKey}`, JSON.stringify(visible));
  }, [preferencesLoaded, storageKey, visible]);
  useEffect(() => {
    if (preferencesLoaded) localStorage.setItem(`erp-table-order:${storageKey}`, JSON.stringify(columnOrder));
  }, [columnOrder, preferencesLoaded, storageKey]);
  const displayColumns = columnOrder.map((key) => columns.find((column) => column.key === key)).filter((column): column is DataColumn<T> => Boolean(column && visible.includes(column.key)));
  function moveColumn(target: string) {
    if (!draggedColumn || draggedColumn === target) return;
    setColumnOrder((current) => { const order = [...current]; const from = order.indexOf(draggedColumn); const to = order.indexOf(target); if (from < 0 || to < 0) return current; order.splice(from, 1); order.splice(to, 0, draggedColumn); return order; });
    setDraggedColumn(null);
  }
  const ordered = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.value) return rows;
    return [...rows].sort((a, b) => {
      const left = column.value!(a); const right = column.value!(b);
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right : String(left ?? '').localeCompare(String(right ?? ''), 'vi', { numeric: true, sensitivity: 'base' });
      return sort.direction === 'asc' ? comparison : -comparison;
    });
  }, [columns, rows, sort]);
  return <>
    <div className="data-table-tools"><button type="button" className="btn btn-outline" aria-expanded={columnMenu} onClick={() => setColumnMenu((value) => !value)}><FaTable /> Cột</button>
      {columnMenu && <div className="column-menu" role="group" aria-label="Hiện cột"><b>Hiện cột</b>{columns.filter((column) => column.hideable !== false).map((column) => <label key={column.key}><input type="checkbox" checked={visible.includes(column.key)} onChange={(event) => setVisible((current) => event.target.checked ? [...current, column.key] : current.filter((key) => key !== column.key))} />{column.label}</label>)}</div>}
    </div>
    <table><thead><tr>{displayColumns.map((column) => <th key={column.key} draggable onDragStart={(event) => { setDraggedColumn(column.key); event.dataTransfer.setData('text/table-column', column.key); event.dataTransfer.effectAllowed = 'move'; }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); moveColumn(event.dataTransfer.getData('text/table-column') || column.key); }} onDragEnd={() => setDraggedColumn(null)} className={draggedColumn === column.key ? 'column-dragging' : undefined}><span className="table-header-content"><GripVertical size={12} className="column-drag-handle" aria-hidden="true" />{column.value ? <button type="button" className="table-sort" aria-label={`Sắp xếp theo ${column.label}`} onClick={() => setSort((current) => ({ key: column.key, direction: current?.key === column.key && current.direction === 'asc' ? 'desc' : 'asc' }))}>{column.label}<FaSort className={sort?.key === column.key ? `sort-icon ${sort.direction}` : 'sort-icon'} /></button> : column.label}</span></th>)}</tr></thead>
      <tbody>{ordered.map((row) => <tr key={rowKey(row)}>{displayColumns.map((column) => <td key={column.key}>{column.render(row)}</td>)}</tr>)}{ordered.length === 0 && <tr><td colSpan={displayColumns.length || 1} className="muted" style={{ textAlign: 'center', padding: 35 }}>{empty}</td></tr>}</tbody></table>
  </>;
}
