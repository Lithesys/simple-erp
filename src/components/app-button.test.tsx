import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Trash2 } from "lucide-react";
import { describe, expect, it } from "vitest";
import { AppButton } from "./app-button";

const testIcon = createElement(Trash2);

describe("AppButton", () => {
  it("keeps buttons with an icon and text in the labeled size", () => {
    const markup = renderToStaticMarkup(
      createElement(
        AppButton,
        { variant: "secondary", iconLeft: testIcon },
        "Danh mục",
      ),
    );

    expect(markup).toContain("Danh mục");
    expect(markup).not.toContain("app-button--icon-only");
  });

  it("marks a button with only a leading icon as icon-only", () => {
    const markup = renderToStaticMarkup(
      createElement(AppButton, {
        variant: "default",
        iconLeft: testIcon,
        "aria-label": "Mở bộ lọc",
      }),
    );

    expect(markup).toContain("app-button--icon-only");
  });

  it("marks a direct Lucide icon as icon-only", () => {
    const markup = renderToStaticMarkup(
      createElement(
        AppButton,
        { variant: "danger", "aria-label": "Xóa" },
        testIcon,
      ),
    );

    expect(markup).toContain("app-button--icon-only");
  });

  it("keeps nested text labels out of the icon-only size", () => {
    const markup = renderToStaticMarkup(
      createElement(
        AppButton,
        { variant: "secondary", iconLeft: testIcon },
        createElement("span", null, "Danh mục"),
      ),
    );

    expect(markup).toContain("Danh mục");
    expect(markup).not.toContain("app-button--icon-only");
  });

  it("allows opaque child components to opt out of icon-only sizing", () => {
    function WrappedLabel() {
      return createElement("span", null, "Tên khách hàng");
    }

    const markup = renderToStaticMarkup(
      createElement(
        AppButton,
        { variant: "ghost", iconOnly: false },
        createElement(WrappedLabel),
      ),
    );

    expect(markup).toContain("Tên khách hàng");
    expect(markup).not.toContain("app-button--icon-only");
  });
});
