"use client";

import { AppInput } from "@/components/app-input";
import { useAutoPrintSetting } from "@/lib/system-settings";
import { useUserAccess } from "@/components/app-frame/hooks/use-user-access";
import { DesktopDatabaseSettings } from "@/components/desktop-settings";

export function SystemSettingsPage() {
  const { access } = useUserAccess();
  const [autoPrint, setAutoPrint, ready] = useAutoPrintSetting(
    access?.user.id ?? null,
  );

  return (
    <section className="system-settings-page">
      <header className="page-heading">
        <div>
          <h1>Cài đặt</h1>
          <p>Tùy chỉnh cách ứng dụng hoạt động trên trình duyệt này.</p>
        </div>
      </header>
      <div className="card system-settings-card">
        <label className="system-setting-row">
          <span className="system-setting-copy">
            <strong>In tự động</strong>
            <span>
              Tự động mở hộp thoại in sau khi sửa hóa đơn thành công.
            </span>
          </span>
          <AppInput
            type="checkbox"
            className="system-setting-checkbox"
            aria-label="In tự động"
            checked={autoPrint}
            disabled={!ready}
            onChange={(event) => setAutoPrint(event.target.checked)}
          />
        </label>
        <p className="system-settings-note">
          Cài đặt này được lưu trong bộ nhớ trình duyệt và không lưu vào cơ sở
          dữ liệu.
        </p>
      </div>
      <DesktopDatabaseSettings canManage={access?.role === "Admin"} />
    </section>
  );
}
