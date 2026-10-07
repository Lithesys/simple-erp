# Component dùng chung

- `SearchInputField`: input tìm kiếm có icon trong field, tùy chọn nút xóa và hỗ trợ gắn ref. Dùng chung trong POS, chọn khách hàng và trang quản lý có bộ lọc.
- `NumberInputField`: chọn toàn bộ giá trị khi focus, hiển thị phân nhóm hàng nghìn, áp dụng min khi nhập và blur. Các form vẫn phải kiểm tra dữ liệu trước khi ghi.
- `DataTable`: sort client-side theo cột có `value`, hiện/ẩn cột, và hỗ trợ trạng thái rỗng. Dùng cho các bảng danh sách có dữ liệu đã nạp về client.
- `AppSelect`: select có style theo token và đưa menu lên portal để tránh bị cắt bởi modal/table.
- `DateRangeInput`: khoảng ngày dùng chung cho báo cáo và danh sách lọc ngày.

Màu và typography theo [design system](../design-system.md). Với dữ liệu phân trang từ database, sort tại trang hiện tại chỉ sắp xếp các dòng đang hiển thị; cần sort server-side nếu yêu cầu thứ tự toàn bộ kết quả.
