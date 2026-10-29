# Cài đặt hệ thống

Các tùy chọn ở **Hệ thống → Cài đặt** chỉ lưu trong `localStorage`, theo tài khoản đăng nhập của trình duyệt hiện tại. Không tạo cột, bảng, RPC hoặc API để đồng bộ các tùy chọn này với database.

Key dùng tiền tố `erp-preference:system:v1:` và có thêm ID tài khoản để tách cài đặt của từng người dùng trên cùng trình duyệt. Tùy chọn **In tự động** mặc định bật và quyết định việc mở hộp thoại in sau khi sửa hóa đơn thành công. Nếu storage bị chặn, lỗi hoặc đầy, trang vẫn tiếp tục hoạt động với giá trị mặc định.

Khi thêm tùy chọn mới, khai báo key và giá trị mặc định trong `src/lib/system-settings.ts`, đọc và ghi bằng hook cùng module này, rồi kiểm tra khởi tạo sau hydration để tránh ghi đè giá trị đã lưu.
