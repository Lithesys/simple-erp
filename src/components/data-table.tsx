'use client';

import { useMemo, useState } from 'react';
import { FaSort, FaTable } from 'react-icons/fa6';

export type DataColumn<T> = { key: string; label: string; render: (row: T) => React.ReactNode; value?: (row: T) => string | number | null; hideable?: boolean };

export function DataTable<T>({ rows, columns, rowKey, empty, initialVisible = columns.map((column) => column.key) }: {
  rows: T[]; columns: DataColumn<T>[]; rowKey: (row: T) => string; empty: React.ReactNode; initialVisible?: string[];
}) {
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const [visible, setVisible] = useState(initialVisible);
  const [columnMenu, setColumnMenu] = useState(false);
  const displayColumns = columns.filter((column) => visible.includes(column.key));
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
    <table><thead><tr>{displayColumns.map((column) => <th key={column.key}>{column.value ? <button type="button" className="table-sort" aria-label={`Sắp xếp theo ${column.label}`} onClick={() => setSort((current) => ({ key: column.key, direction: current?.key === column.key && current.direction === 'asc' ? 'desc' : 'asc' }))}>{column.label}<FaSort className={sort?.key === column.key ? `sort-icon ${sort.direction}` : 'sort-icon'} /></button> : column.label}</th>)}</tr></thead>
      <tbody>{ordered.map((row) => <tr key={rowKey(row)}>{displayColumns.map((column) => <td key={column.key}>{column.render(row)}</td>)}</tr>)}{ordered.length === 0 && <tr><td colSpan={displayColumns.length || 1} className="muted" style={{ textAlign: 'center', padding: 35 }}>{empty}</td></tr>}</tbody></table>
  </>;
}
