export type DataTableColumnVisibility = {
  key: string;
  hideable?: boolean;
};

export function mergeRequiredVisibleColumns(
  visibleKeys: string[],
  columns: DataTableColumnVisibility[],
) {
  const availableKeys = new Set(columns.map((column) => column.key));
  const merged = [...new Set(visibleKeys.filter((key) => availableKeys.has(key)))];

  for (const column of columns) {
    if (column.hideable === false && !merged.includes(column.key))
      merged.push(column.key);
  }

  return merged;
}
