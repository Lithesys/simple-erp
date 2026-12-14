import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SearchInputField } from "./search-input-field";

describe("SearchInputField submit behavior", () => {
  it("uses a search form when a submit handler is provided", () => {
    const markup = renderToStaticMarkup(
      createElement(SearchInputField, {
        value: "",
        onChange: () => {},
        onSubmit: () => {},
        "aria-label": "Tìm hàng hóa",
      }),
    );

    expect(markup).toMatch(/<form[^>]*role="search"/);
    expect(markup).toContain('aria-label="Tìm hàng hóa"');
  });

  it("keeps live suggestion searches outside a form by default", () => {
    const markup = renderToStaticMarkup(
      createElement(SearchInputField, {
        value: "",
        onChange: () => {},
        "aria-label": "Tìm khách hàng",
      }),
    );

    expect(markup).toContain('<div class="search-input-field">');
    expect(markup).not.toContain("<form");
  });
});
