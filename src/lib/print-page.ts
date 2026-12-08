import { toast } from "react-toastify";
import { getSilentPrintSetting } from "@/lib/system-settings";

export async function printPage() {
  if (typeof window === "undefined") return;
  if (!window.erpDesktop) {
    window.print();
    return;
  }

  try {
    const result = await window.erpDesktop.printPage(getSilentPrintSetting());
    if (!result.ok) throw new Error(result.message || "Printing failed.");
  } catch (error: unknown) {
    console.error("Desktop printing failed.", error);
    toast.error("Không thể in. Vui lòng kiểm tra máy in mặc định.");
  }
}
