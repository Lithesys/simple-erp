import { AppButton } from "@/components/app-button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function AppPagination({
  page,
  pageSize,
  totalRows,
  onPageChange,
  disabled = false,
}: {
  page: number;
  pageSize: number;
  totalRows: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const firstRow = totalRows === 0 ? 0 : page * pageSize + 1;
  const lastRow = Math.min((page + 1) * pageSize, totalRows);

  return (
    <nav className="pagination" aria-label="Phân trang">
      <div
        className="pagination-status"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        <span>
          {firstRow.toLocaleString("vi-VN")}–{lastRow.toLocaleString("vi-VN")} /{" "}
          {totalRows.toLocaleString("vi-VN")} kết quả
        </span>
        <span className="muted">
          Trang {page + 1} / {pageCount}
        </span>
      </div>
      <div className="pagination-actions">
        <AppButton
          variant="default"
          aria-label="Trang trước"
          iconLeft={<ChevronLeft size={16} />}
          type="button"
          disabled={disabled || page === 0}
          onClick={() => onPageChange(Math.max(0, page - 1))}
        >
          Trước
        </AppButton>
        <AppButton
          variant="default"
          aria-label="Trang sau"
          iconRight={<ChevronRight size={16} />}
          type="button"
          disabled={disabled || (page + 1) * pageSize >= totalRows}
          onClick={() => onPageChange(page + 1)}
        >
          Sau
        </AppButton>
      </div>
    </nav>
  );
}
