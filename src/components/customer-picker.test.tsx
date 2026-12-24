import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/client", () => ({
  createClient: () => ({}),
}));

import { CustomerPicker } from "./customer-picker";

function renderCustomerPicker(submitFreeTextOnEnter = false) {
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(CustomerPicker, {
        value: { name: "", phone: "", address: "" },
        onChange: () => undefined,
        disabled: false,
        searchOnly: true,
        suggestionsEnabled: false,
        submitFreeTextOnEnter,
      }),
    ),
  );
}

describe("CustomerPicker search submission", () => {
  it("uses a search form when free text is submitted with Enter", () => {
    const markup = renderCustomerPicker(true);

    expect(markup).toMatch(/<form[^>]*role="search"/);
    expect(markup).toContain('role="combobox"');
  });

  it("keeps ordinary customer pickers outside a search form", () => {
    const markup = renderCustomerPicker();

    expect(markup).not.toContain("<form");
  });
});
