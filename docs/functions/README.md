# Nhóm function nghiệp vụ

Các database function/RPC là hợp đồng nghiệp vụ ở phía server. Tham số và quyền chi tiết được định nghĩa trong migrations tại `supabase/migrations/`.

## Bán hàng và tồn kho

- `checkout_order`: tạo hóa đơn idempotent, kiểm tra bảng giá/giá kỳ vọng và ghi các dòng bán cùng cập nhật tồn.
- `record_stock_change` trigger: ghi thay đổi tồn thành `inventory_movements`, gắn với hóa đơn khi có checkout context.
- `delete_order`: xóa đơn theo quyền và hoàn số lượng về kho trong giao dịch database.
- `edit_order`: sửa thông tin khách, giảm giá và số lượng dòng đơn; khóa đơn/sản phẩm, kiểm tra tồn kho, cập nhật hàng hóa, tổng tiền và nhật ký tồn kho trong một giao dịch. Cần quyền `orders.edit`.
- `get_product_inventory_history`: trả lịch sử nhập, bán và điều chỉnh tồn theo sản phẩm.
- `get_product_sales_summary`: tổng hợp lượng bán và doanh thu sản phẩm theo ngày.

## Nhập hàng

- `create_purchase_order`: tạo đơn nhập chờ duyệt cùng các dòng hàng và khóa idempotency.
- `receive_purchase_order`: duyệt đơn, tăng tồn và ghi nhận giao dịch tồn kho.

## Quản trị và truy vấn

- `search_customers`: tìm khách hàng và phân trang theo quyền database.
- `archive_product`: ngừng kinh doanh sản phẩm mà vẫn giữ dữ liệu đơn cũ.
- `export_products`: trả danh mục và tổng lượng bán trong khoảng ngày cho chức năng xuất CSV.
- `orders_summary`: tổng hợp số đơn, tổng tiền hàng và tổng thanh toán theo bộ lọc.

Khi thay đổi hành vi, cập nhật migration và trang/component gọi RPC, rồi bổ sung ghi chú này nếu hợp đồng nghiệp vụ thay đổi.
