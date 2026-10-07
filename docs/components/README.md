# Component dùng chung

- `SearchInputField`: input tìm kiếm có icon trong field, tùy chọn nút xóa và hỗ trợ gắn ref. Dùng chung trong POS, chọn khách hàng và trang quản lý có bộ lọc.
- `NumberInputField`: chọn toàn bộ giá trị khi focus, hiển thị phân nhóm hàng nghìn, áp dụng min khi nhập và blur. Các form vẫn phải kiểm tra dữ liệu trước khi ghi.
- `DataTable`: sort client-side theo cột có `value`, hiện/ẩn cột, và hỗ trợ trạng thái rỗng. Dùng cho các bảng danh sách có dữ liệu đã nạp về client.
- `LoadingSkeleton`: trạng thái chờ tải dùng chung với `react-loading-skeleton`.
- `usePreference`: lưu bộ lọc và trạng thái bảng theo trình duyệt trong `localStorage`.
- `AppProviders`: khởi tạo React Query với thời hạn cache mặc định để tái sử dụng kết quả giữa các lần vào trang.
- `AppSelect`: select có style theo token và đưa menu lên portal để tránh bị cắt bởi modal/table.
- `DateRangeInput`: khoảng ngày dùng chung cho báo cáo và danh sách lọc ngày.
- `formatDate` / `formatDateTime`: Day.js hiển thị theo giờ Việt Nam lần lượt dạng `DD/MM/YYYY` và `DD/MM/YYYY HH:mm`.

Màu và typography theo [design system](../design-system.md). Với dữ liệu phân trang từ database, sort tại trang hiện tại chỉ sắp xếp các dòng đang hiển thị; cần sort server-side nếu yêu cầu thứ tự toàn bộ kết quả.
