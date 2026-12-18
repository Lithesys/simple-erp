import { toast } from "react-toastify";
import { getSilentPrintSetting } from "@/lib/system-settings";
import { waitForPrintPageFocus } from "@/lib/print-page-focus";

function waitForRenderFrames() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

async function waitForBrowserPrintPage() {
  const hasFocus = () =>
    document.visibilityState === "visible" && document.hasFocus();
  const subscribe = (onFocus: () => void) => {
    const handleFocus = () => onFocus();
    document.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("focus", handleFocus);
    };
  };

  while (true) {
    await waitForPrintPageFocus(hasFocus, subscribe);
    await waitForRenderFrames();
    if (hasFocus()) return;
  }
}

export async function printPage() {
  if (typeof window === "undefined") return;

  if (!window.erpDesktop) {
    // Browsers suspend animation frames and block native print UI in background tabs.
    await waitForBrowserPrintPage();
    window.print();
    return;
  }

  if (document.visibilityState === "visible" && document.hasFocus()) {
    await waitForRenderFrames();
  }

  try {
    const result = await window.erpDesktop.printPage(getSilentPrintSetting());
    if (!result.ok) throw new Error(result.message || "Printing failed.");
  } catch (error: unknown) {
    console.error("Desktop printing failed.", error);
    toast.error("Không thể in. Vui lòng kiểm tra máy in mặc định.");
  }
}
