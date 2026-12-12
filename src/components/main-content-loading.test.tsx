import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MainContentLoadingOverlay } from "./main-content-loading";

describe("main content loading overlay", () => {
  it("renders a centered page loading status with a spinner", () => {
    const markup = renderToStaticMarkup(
      createElement(MainContentLoadingOverlay, {
        style: {
          position: "fixed",
          top: 40,
          left: 20,
          width: 800,
          height: 600,
        },
      }),
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain("main-content-loading-spinner");
    expect(markup).toContain("Đang cập nhật dữ liệu…");
    expect(markup).toContain('data-testid="main-content-loading-overlay"');
  });
});
