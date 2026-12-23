import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppSelect } from "./app-select";

const options = [
  {
    value: "LDL-000117",
    label: "LDL-000117 · Nuti Cam",
    sku: "LDL-000117",
    productName: "Nuti Cam",
    presentation: {
      kind: "management-product" as const,
      sku: "LDL-000117",
      name: "Nuti Cam",
    },
  },
];

describe("AppSelect", () => {
  it("can hide React Select multi-value tags for custom chips", () => {
    const markup = renderToStaticMarkup(
      createElement(AppSelect, {
        ariaLabel: "Tìm sản phẩm",
        options,
        value: ["LDL-000117"],
        onChange: () => {},
        isMulti: true,
        hideMultiValueTags: true,
      }),
    );

    expect(markup).not.toContain("app-select-multi-value");
    expect(markup).not.toContain("Nuti Cam");
  });

  it("keeps the built-in tags when custom chips are not requested", () => {
    const markup = renderToStaticMarkup(
      createElement(AppSelect, {
        ariaLabel: "Tìm sản phẩm",
        options,
        value: ["LDL-000117"],
        onChange: () => {},
        isMulti: true,
      }),
    );

    expect(markup).toContain("app-select-multi-value");
    expect(markup).toContain("LDL-000117");
    expect(markup).toContain(" - ");
    expect(markup).toContain("Nuti Cam");
  });
});
