# Lan Duy Linh POS

Ứng dụng bán hàng tiếng Việt, xây bằng Next.js App Router, TypeScript và Supabase Auth/Postgres. Giao diện quầy bán hỗ trợ tìm mã/tên hàng, nhiều bảng giá, số lượng lẻ, giảm giá VNĐ, hóa đơn in 80mm và tồn kho âm khi thanh toán.

## Yêu cầu

- Node.js 20.9 trở lên và npm.
- Tài khoản Supabase có quyền trên project `ttumcjyifxgziwvjfrlv` (URL `https://ttumcjyifxgziwvjfrlv.supabase.co`).
- Docker Desktop nếu cần chạy Supabase local.

## Chạy ứng dụng

1. Cài dependency: `npm ci`.
2. Sao chép `.env.example` thành `.env.local`, rồi điền publishable/anon key và service role key từ đúng Supabase project. Service role key chỉ dùng phía máy chủ; không thêm tiền tố `NEXT_PUBLIC_` cho key này.
3. Áp dụng migration vào project đã liên kết: `supabase link --project-ref ttumcjyifxgziwvjfrlv`, sau đó `supabase db push`. Kiểm tra migration trước khi chạy trên project có dữ liệu.
4. Tạo tài khoản ban đầu: `npm run bootstrap:admin`. Lần đầu tạo `admin@gmail.com` với mật khẩu tạm `Admin@123`; chạy lại không đặt lại mật khẩu. Đăng nhập và đổi mật khẩu ngay trong Tài khoản của tôi.
5. Chạy `npm run dev` và mở `http://localhost:3000`.

Auth signup bị tắt trong Supabase CLI config. Migration cũng chỉ tạo hồ sơ ứng dụng cho tài khoản có `app_metadata.erp_managed=true`, do đó user signup ngoài luồng quản trị sẽ không được cấp quyền dùng ứng dụng.

### Supabase local

Chạy `supabase start`, sau đó `supabase db reset` để áp dụng migration. Lấy URL/key local từ `supabase status -o env`; sử dụng `SUPABASE_SERVICE_ROLE_KEY` riêng cho script tạo tài khoản. Project local không thay đổi dữ liệu trên project cloud.

## Các lệnh kiểm tra

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

## Quyền và dữ liệu

- Quyền tài khoản được lấy trực tiếp từ role hiện tại trong Postgres, không dựa vào metadata do người dùng sửa được.
- Bảng `product_costs` có RLS riêng; chỉ role có quyền xem giá vốn mới đọc được.
- Giao dịch thanh toán dùng một RPC trong transaction: kiểm tra giá, lưu ảnh chụp từng dòng, trừ kho và ghi chuyển động tồn; khóa hàng tồn khi có nhiều giao dịch cùng lúc. Mỗi yêu cầu có khóa idempotency để tránh lưu/trừ kho lặp khi retry.
- Tên/mã/giá/đơn vị trong hóa đơn là ảnh chụp tại thời điểm bán. Hàng hóa và bảng giá đã dùng nên được ngừng hoạt động thay vì xóa.
- Trước khi dùng trên project thật, chạy migration trên project trắng đúng ref, tạo admin, rồi xác minh RLS và in hóa đơn trên thiết bị cần sử dụng.

## Cấu trúc

- `src/app/`: routes, API handlers và layout.
- `src/components/`: quầy bán, hàng hóa, bảng giá, đơn hàng, tài khoản và role.
- `src/lib/`: Supabase clients, quyền, định dạng và tính tiền.
- `supabase/migrations/`: schema, RLS và transaction checkout.
- `scripts/create-admin.mjs`: tạo hồ sơ Admin đầu tiên qua Supabase Auth Admin API.
