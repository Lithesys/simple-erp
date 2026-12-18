import { describe, expect, it, vi } from "vitest";
import { waitForPrintPageFocus } from "./print-page-focus";

describe("waitForPrintPageFocus", () => {
  it("waits until the print page is focused and removes its listener", async () => {
    let focused = false;
    let notifyFocus: (() => void) | undefined;
    const unsubscribe = vi.fn();
    let resolved = false;
    const pending = waitForPrintPageFocus(
      () => focused,
      (onFocus) => {
        notifyFocus = onFocus;
        return unsubscribe;
      },
    ).then(() => {
      resolved = true;
    });

    await Promise.resolve();
    expect(resolved).toBe(false);

    focused = true;
    notifyFocus?.();
    await pending;

    expect(resolved).toBe(true);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("does not subscribe when the print page already has focus", async () => {
    const subscribe = vi.fn();

    await waitForPrintPageFocus(() => true, subscribe);

    expect(subscribe).not.toHaveBeenCalled();
  });

  it("subscribes safely when focus arrives during listener setup", async () => {
    let focusChecks = 0;
    const unsubscribe = vi.fn();

    await waitForPrintPageFocus(
      () => focusChecks++ > 0,
      (onFocus) => {
        onFocus();
        return unsubscribe;
      },
    );

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
