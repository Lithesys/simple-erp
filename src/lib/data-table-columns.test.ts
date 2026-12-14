import { describe, expect, it } from "vitest";
import { mergeRequiredVisibleColumns } from "./data-table-columns";

describe("mergeRequiredVisibleColumns", () => {
  it("keeps required columns visible when older preferences do not include them", () => {
    expect(
      mergeRequiredVisibleColumns(["purchase_no", "status"], [
        { key: "purchase_no" },
        { key: "created_by_name", hideable: false },
        { key: "received_at", hideable: false },
        { key: "status" },
      ]),
    ).toEqual(["purchase_no", "status", "created_by_name", "received_at"]);
  });

  it("filters stale keys and does not duplicate required columns", () => {
    expect(
      mergeRequiredVisibleColumns(
        ["unknown", "received_at", "purchase_no", "purchase_no"],
        [
          { key: "purchase_no" },
          { key: "received_at", hideable: false },
          { key: "actions", hideable: false },
        ],
      ),
    ).toEqual(["received_at", "purchase_no", "actions"]);
  });
});
