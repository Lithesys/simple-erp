# Lộ trình trợ lý ERP

## Đã triển khai trong đợt này

- Gán một danh mục cho mỗi hàng hóa với tối đa một cấp cha và một cấp con.
- Cập nhật hàng loạt giá bán cho đúng danh mục được chọn. Không tự áp dụng cho danh mục con.
- Tính giá đích từ bảng giá nguồn cộng một khoản tiền.
- Cộng hoặc trừ vào giá hiện tại của các bảng giá đích đã chọn.
- Xem trước từng ô giá, bỏ qua ô thiếu giá nguồn hoặc giá hiện tại khi chức năng cần dữ liệu đó, và giới hạn một lần áp dụng ở 100 ô.
- Tra cứu tồn hiện tại, các biến động gần đây, hàng dưới ngưỡng do người dùng nêu, và số combo ước tính dựa trên thành phần giới hạn.
- Giữ ngữ cảnh theo hội thoại và dùng catalog ERP hiện tại trong lời nhắc hệ thống.

## Gợi ý chức năng tiếp theo

1. **Lịch sử và kiểm toán giá**. Lưu giá trước, giá sau, bảng giá, người thực hiện, thời điểm và lý do. Sau đó trợ lý có thể trả lời giá đổi khi nào và đề xuất hoàn tác có xác nhận.
2. **Tạo phiếu nhập nháp từ hàng tồn thấp**. Đề xuất số lượng cần mua dựa trên tồn hiện tại, mức tối thiểu và lịch sử bán. Người dùng rà soát nhà cung cấp và số lượng trước khi mở màn hình nhập.
3. **Tạo phiếu kiểm kho nháp**. Chọn một danh mục hoặc các mặt hàng tồn thấp, đưa số tồn hệ thống vào phiếu để nhân viên đi kiểm đếm. Chỉ cập nhật kho khi người dùng hoàn tất phiếu.
4. **Gán danh mục hàng loạt**. Cho phép chọn nhiều mặt hàng và chuyển chúng sang một danh mục chính xác. Modal cần chỉ rõ số mặt hàng, danh mục hiện tại và kết quả sau cập nhật.
5. **Phân tích bán chậm và hàng cần bổ sung**. So sánh tốc độ bán theo khoảng ngày, bảng giá hoặc nhân viên, đồng thời giải thích nguồn số liệu và giới hạn của phép tính.
6. **Đơn bán từ mẫu hoặc hội thoại trước**. Tạo đơn nháp từ danh sách mặt hàng đã lưu hoặc bản nháp được chọn trong lịch sử, sau đó kiểm tra lại giá và khách hàng trong POS.

## Chức năng cần dữ liệu nền trước

- Quản lý lô, hạn sử dụng và cảnh báo hàng sắp hết hạn cần schema lô hàng, lịch sử nhập/xuất theo lô và quy tắc xuất kho.
- Đề xuất nhà cung cấp và tự chọn lượng nhập cần có danh mục nhà cung cấp, giá nhập gần nhất, lead time và tồn tối thiểu.
- Hoàn tác giá chính xác cần bảng lịch sử giá trước khi cho phép phục hồi tự động.

## Quy tắc cho GPT-OSS-20B

- Tự điền dữ kiện chỉ khi catalog hoặc câu vừa nêu phân giải được duy nhất.
- Hỏi lại khi thiếu số tiền, sản phẩm, danh mục, bảng giá nguồn hoặc ngưỡng tồn cần thiết.
- Lệnh nêu toàn bộ mặt hàng không đồng nghĩa với lệnh nêu một danh mục. Danh mục cha chỉ khớp chính tên được chọn.
- Phân biệt giá đích bằng giá nguồn cộng khoản tiền với thao tác cộng khoản tiền vào giá đích hiện tại.
- Lệnh ghi chỉ tạo đề xuất. Chỉ lưu sau khi người dùng rà soát và xác nhận.
- Không bỏ qua giới hạn 100 ô giá, không thay dữ liệu thiếu bằng 0 và báo rõ các hàng bị bỏ qua.
