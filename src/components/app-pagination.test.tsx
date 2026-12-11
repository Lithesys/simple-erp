import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppPagination } from "./app-pagination";

describe("AppPagination", () => {
  it("announces the visible result range and disables navigation at the end", () => {
    const markup = renderToStaticMarkup(
      createElement(AppPagination, {
        page: 1,
        pageSize: 10,
        totalRows: 12,
        onPageChange: vi.fn(),
      }),
    );

    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain("11–12 / 12 kết quả");
    expect(markup).toContain("Trang 2 / 2");
    expect(markup).toMatch(/aria-label="Trang sau"[^>]*disabled/);
    expect(markup).not.toMatch(/aria-label="Trang trước"[^>]*disabled/);
  });

  it("announces an empty result set clearly", () => {
    const markup = renderToStaticMarkup(
      createElement(AppPagination, {
        page: 0,
        pageSize: 20,
        totalRows: 0,
        onPageChange: vi.fn(),
      }),
    );

    expect(markup).toContain("0–0 / 0 kết quả");
    expect(markup).toContain("Trang 1 / 1");
  });
});
