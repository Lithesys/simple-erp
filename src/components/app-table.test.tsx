import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppTable } from "./app-table";

describe("AppTable refreshing state", () => {
  it("announces refreshes while keeping existing table content visible", () => {
    const markup = renderToStaticMarkup(
      createElement(
        AppTable,
        { refreshing: true },
        createElement(
          "tbody",
          null,
          createElement(
            "tr",
            null,
            createElement("td", null, "Existing data"),
          ),
        ),
      ),
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain("Đang cập nhật dữ liệu…");
    expect(markup).toMatch(/<table[^>]*aria-busy="true"/);
    expect(markup).toContain("Existing data");
  });

  it("does not show a refresh status while idle", () => {
    const markup = renderToStaticMarkup(createElement(AppTable));

    expect(markup).not.toContain('role="status"');
    expect(markup).not.toContain("aria-busy");
  });
});
