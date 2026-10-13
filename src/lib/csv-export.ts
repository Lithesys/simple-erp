export type CsvExportColumn<Row> = {
  key: string;
  label: string;
  read: (row: Row) => unknown;
};

function escapeCsvCell(value: unknown) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@]/.test(text.trimStart()))
    text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function createCsv<Row>(columns: CsvExportColumn<Row>[], rows: Row[]) {
  return (
    "\ufeff" +
    [
      columns.map((column) => escapeCsvCell(column.label)).join(","),
      ...rows.map((row) =>
        columns.map((column) => escapeCsvCell(column.read(row))).join(","),
      ),
    ].join("\r\n")
  );
}
