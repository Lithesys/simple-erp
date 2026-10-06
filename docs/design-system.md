# Design system

## Nguồn và phạm vi

Bộ giá trị gốc do Louis cung cấp từ màn hình bán hàng KiotViet. Kích thước chữ đã chuẩn hóa về px; màu gốc được giữ nguyên. Đây không phải kết quả kiểm tra trực tiếp KiotViet trong lần triển khai này.

`src/app/tokens.css` là nguồn duy nhất cho giá trị màu. `src/app/globals.css` dùng token cho các lớp chung; component dùng `var(--...)` khi cần inline style. Token áp dụng cho đăng nhập, bán hàng, quản lý, tài khoản và hóa đơn in.

## Màu

| Token | Giá trị | Sử dụng |
| --- | --- | --- |
| `--primary` | `#0070F4` | Thanh trên, nút chính, tổng thanh toán |
| `--secondary` | `#677484` | Nút phụ và nút In |
| `--text-primary` | `#15171A` | Nội dung |
| `--text-secondary` | `#525D6A` | Chú thích |
| `--text-icon` | `#292E35` | Thao tác icon |
| `--surface` | `#FFFFFF` | Panel, ô nhập |
| `--surface-subtle` | `#F7F8F9` | Vùng phụ |
| `--background` | `#F0F1F3` | Nền trang, tìm khách |
| `--background-end` | `#E8EAED` | Cuối gradient nền |

Màu trạng thái bổ sung gồm `--success`, `--warning`, `--danger` và nền `*-subtle`; đường viền dùng `--border`, `--border-subtle`. Hóa đơn dùng `--print-text`, `--print-border` để giữ độ tương phản khi in. Backdrop dùng `--overlay`, nền trắng bán trong suốt dùng `--surface-overlay`.

## Font, khoảng cách và bo góc

Roboto được nạp một lần bằng `next/font/google` trong root layout, có subset Latin và tiếng Việt, `display: swap`, rồi phục vụ từ ứng dụng. Build cần truy cập Google Fonts để tải font. Font fallback là Helvetica, Arial, sans-serif. Dự án tiếp tục dùng Lucide; không cần Font Awesome Pro hay font Inter của widget hỗ trợ.

- Chữ: `--font-size-sm` 13px, `--font-size-base` 14px, `--font-size-md` 16px, `--font-size-lg` 18px; line-height 1.4.
- Độ đậm: `--weight-regular` 400, `--weight-medium` 500, `--weight-bold` 700.
- Khoảng cách: `--space-1` đến `--space-6`: 4, 8, 12, 16, 20, 24px.
- Bo góc: input 5px, button 8px, lớn 10px, panel phụ 12px, tròn 999px.
- Bóng: `--shadow-card`, `--shadow-search`, `--shadow-focus`.

Ô `.field` dùng chiều cao 32px và chữ 12px để phù hợp luồng thao tác POS gọn. Các select React và menu ngày dùng cùng kích thước, màu và focus state từ token. Giữ kích thước chữ chuyên biệt của bảng và hóa đơn in.

## Thành phần và trạng thái

- `.btn.btn-primary`: nền primary, chữ trắng.
- `.btn.btn-secondary`: nền secondary, chữ trắng.
- `.btn.btn-text`: trong suốt, chữ primary, độ đậm 400.
- `.btn.btn-xl`, `.btn-pay`, `.btn-print`: chữ 16px/500, padding 13px 26px, bo góc 10px. Nút In giữ padding ngang 8px cho cột 90px hiện có.
- `.field`: ô nhập có border và focus ring. `.card`, `.pos-panel`: nền surface.

Hover, focus và disabled là **quy ước bổ sung của dự án**, chưa được xác minh với KiotViet: hover dùng `--primary-hover`/`--secondary-hover`; focus bàn phím có outline; disabled giảm opacity và đổi con trỏ. Focus trên thanh xanh dùng outline trắng.

## Cách sử dụng

```css
.example {
  color: var(--text-primary);
  background: var(--surface);
  border: 1px solid var(--border);
  padding: var(--space-4);
  border-radius: var(--radius-lg);
}
```

```tsx
<button className="btn btn-primary">Lưu</button>
<button className="btn btn-secondary">Hủy</button>
<button className="btn btn-text">+ Thêm tài khoản</button>
```

Tailwind cũng có semantic utilities như `bg-primary`, `bg-surface`, `text-text-primary`, `border-border`, `font-sans` qua `@theme inline`. Không dùng màu hex/RGB hoặc palette Tailwind cố định trong component; thêm token theo vai trò nếu token hiện tại chưa đủ. `transparent`, `inherit`, `currentColor` được phép vì không tạo palette riêng.

## Kiểm tra khi thay đổi

Chạy `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Kiểm tra trực quan đăng nhập, POS, bảng quản lý, modal, focus, disabled, màn hình nhỏ và hóa đơn in. Kiểm tra trang được bảo vệ cần phiên đăng nhập; build thành công không thay thế việc kiểm tra các trạng thái này.

### Kết quả triển khai ngày 06/10/2026

- Lint, typecheck, 11 bài test và production build thành công.
- Trang đăng nhập đã được xem trên trình duyệt ở 1280 × 720: font tính toán là Roboto, nút có nền `rgb(0, 112, 244)`, chữ trắng và bo góc 8px.
- Quét source không còn mã màu hex/RGB/HSL ngoài `tokens.css`, không có token được tham chiếu nhưng chưa định nghĩa.
- Chưa kiểm tra trực quan các trang sau đăng nhập, responsive và bản in trong phiên này.
