import { describe, expect, it } from "vitest";
import { resolvePrintableReceipt } from "./receipt-print-state";

describe("resolvePrintableReceipt", () => {
  it("keeps the paid receipt available after its confirmation dialog closes", () => {
    const paidReceipt = { order_no: "DH-42", total: 125000 };
    const currentDraft = { order_no: "TẠM TÍNH", total: 0 };

    expect(resolvePrintableReceipt(paidReceipt, null, currentDraft)).toBe(
      paidReceipt,
    );
  });

  it("uses the active receipt, then the current draft when no print snapshot exists", () => {
    const activeReceipt = { order_no: "DH-42" };
    const currentDraft = { order_no: "TẠM TÍNH" };

    expect(resolvePrintableReceipt(null, activeReceipt, currentDraft)).toBe(
      activeReceipt,
    );
    expect(resolvePrintableReceipt(null, null, currentDraft)).toBe(
      currentDraft,
    );
  });
});
