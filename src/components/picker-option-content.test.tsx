import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PickerOptionContent } from "./picker-option-content";

describe("PickerOptionContent", () => {
  it("renders customer name and contact details on separate lines", () => {
    const markup = renderToStaticMarkup(
      createElement(PickerOptionContent, {
        presentation: {
          kind: "customer",
          name: "Nguyễn Thị Hoa",
          phone: "0900123456",
          address: "30 Hoàng Thị Loan",
        },
      }),
    );

    expect(markup).toContain("picker-option-content--customer");
    expect(markup).toContain("picker-option-content__primary");
    expect(markup).toContain("picker-option-content__secondary");
    expect(markup).toContain("Nguyễn Thị Hoa");
    expect(markup).toContain("0900123456 - 30 Hoàng Thị Loan");
  });

  it("shows an address without inventing a missing phone number", () => {
    const markup = renderToStaticMarkup(
      createElement(PickerOptionContent, {
        presentation: {
          kind: "customer",
          name: "Nguyễn Thị Hoa",
          address: "30 Hoàng Thị Loan",
        },
      }),
    );

    expect(markup).toContain("30 Hoàng Thị Loan");
    expect(markup).not.toContain("Chưa có số điện thoại");
  });

  it("renders POS product name and stock details", () => {
    const markup = renderToStaticMarkup(
      createElement(PickerOptionContent, {
        presentation: {
          kind: "pos-product",
          name: "Nuti Cam",
          stock: "Tồn: 120 Thùng",
        },
      }),
    );

    expect(markup).toContain("picker-option-content--pos-product");
    expect(markup).toContain("Nuti Cam");
    expect(markup).toContain("Tồn: 120 Thùng");
  });

  it("renders management product SKU and name in one compact row", () => {
    const markup = renderToStaticMarkup(
      createElement(PickerOptionContent, {
        presentation: {
          kind: "management-product",
          sku: "LDL-000117",
          name: "Nuti Cam",
        },
      }),
    );

    expect(markup).toContain("picker-option-content--management-product");
    expect(markup).toContain("LDL-000117");
    expect(markup).toContain(" - ");
    expect(markup).toContain("Nuti Cam");
  });
});
