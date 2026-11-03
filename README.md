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

## Ứng dụng Windows Desktop

Ứng dụng Electron đóng gói Next.js và một engine PostgreSQL PGlite riêng cho chế độ ngoại tuyến vào bộ cài Windows x64. Engine chạy trong tiến trình riêng, giữ dữ liệu trong thư mục dữ liệu ứng dụng của Windows và hỗ trợ các migration, transaction, trigger, function, RLS, `pgcrypto` và `unaccent` mà ERP đang dùng. Người dùng cuối không cần cài Node.js, PostgreSQL hoặc Docker.

Trên Windows, cài dependency và tạo bộ cài:

```powershell
npm ci
npm run desktop:build
```

Bộ cài NSIS nằm trong `release/`. Khi phát triển giao diện desktop, dùng `npm run desktop:dev`. Bản local mới khởi tạo có tài khoản `admin` / `admin`; hãy đổi mật khẩu sau lần đăng nhập đầu tiên.

Mở **Hệ thống → Cài đặt → Cơ sở dữ liệu** để kiểm tra và chuyển nguồn dữ liệu. PostgreSQL nhận URI `postgresql://` hoặc `postgres://`. Chọn **Supabase** để dùng dữ liệu và tài khoản Auth của project hiện có; nhập database URI, project URL, anon key và service role key. Service role key và database password được lưu mã hóa bằng kho bảo mật Windows, không được đóng gói vào trình duyệt.

Ứng dụng chỉ khởi tạo schema khi database đích trống và người dùng xác nhận trong bước **Lưu và chuyển cơ sở dữ liệu**. Tài khoản mặc định cho database mới là `admin/admin`; mật khẩu được băm và chỉ tạo một lần khi khởi tạo. Chọn **PostgreSQL** để kết nối lại database desktop đã tạo trước đó; chọn **Supabase** cho project Supabase hiện có để giữ nguyên danh tính và mật khẩu trong Supabase Auth. Chuyển database không sao chép dữ liệu; ứng dụng xóa session và khởi động lại để mở database mới. Nếu kết nối hiện tại lỗi, đường dẫn **Thiết lập hoặc sửa kết nối cơ sở dữ liệu** ở màn hình đăng nhập vẫn mở được trang khôi phục.

Nút **Kiểm tra cập nhật** tải phiên bản đã phát hành trên GitHub Releases. Tạo release bằng tag `vX.Y.Z`; GitHub Actions tạo bộ cài và metadata cập nhật. Mặc định release repository là `Lithesys/erp-landuylinh`; đổi `DESKTOP_RELEASE_OWNER` hoặc `DESKTOP_RELEASE_REPO` khi build để trỏ tới repository phân phối công khai khác. Nếu repository phân phối tách khỏi repository mã nguồn, thêm secret CI `DESKTOP_PUBLISH_TOKEN` có quyền tạo release ở repository đó.

Build Windows tải PostgREST v14.18 và thư viện client PostgreSQL 17.11 từ nguồn phát hành chính thức, kiểm tra SHA-256 rồi đóng gói binary/DLL cùng ứng dụng. Các migration hiện có chạy theo từng transaction trên PGlite khi khởi tạo; nâng cấp local tạo backup trước khi chạy migration. PostgreSQL từ xa chạy PostgREST riêng trong tiến trình dịch vụ desktop. Chìa khóa kết nối được mã hóa bằng `safeStorage` của Electron trên Windows.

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

## Nhập hàng hóa từ bảng giá Excel

`scripts/extract-product-seed.py` đọc workbook bằng Python có `openpyxl`, kiểm tra đúng 7 cột và xuất JSON trung gian. Không thay đổi file Excel. Chạy:

```powershell
python scripts/extract-product-seed.py <source.xlsx> <seed.json>
node --env-file=.env.local scripts/seed-products.mjs <seed.json>
node --env-file=.env.local scripts/seed-products.mjs <seed.json> --execute
node --env-file=.env.local scripts/seed-products.mjs <seed.json> --verify
```

Lệnh mặc định chỉ kiểm tra trước khi nhập. `--execute` ghi vào project đã cấu hình; `--verify` chỉ đọc và đối chiếu. Script dùng URL và service role key trong `.env.local` ở máy quản trị, không đưa key vào client. Giữ JSON, snapshot `.before.json` và báo cáo `.result.json` ngoài repository vì chứa dữ liệu hàng hóa.

Ánh xạ: Tên hàng → tên; Đơn vị tính → đơn vị (trống dùng `cái`); Tồn kho → tồn kho, giữ số âm; Giá vốn → giá vốn; Bảng giá chung → Giá chung; Giá chở đi → Chở đi; Giá sĩ → Giá sĩ. Ô giá chở đi/giá sĩ trống dùng 0. Mỗi dòng nguồn có ID ổn định theo SHA-256 của workbook và số dòng, giữ riêng các tên trùng và tránh tạo lặp khi chạy lại cùng file. File thay đổi cần được xem xét như một đợt nhập mới. Mã hàng do database tự sinh.

Các bảng được ghi theo lô 50, không phải một transaction toàn bộ file. Nếu lỗi giữa chừng, giữ nguyên JSON và chạy kiểm tra trước khi tiếp tục; script từ chối dữ liệu tên/đơn vị/tồn kho bị thay đổi hoặc giá đã có khác nguồn. Không chạy lại sau khi đã bắt đầu bán hàng. Giá vốn 0 được xem là mặc định có thể hoàn thiện khi phục hồi đợt nhập.

Ngày 06/10/2026 đã nhập `BangGia_KV06102026-153633-085.xlsx`: 142 hàng hóa, 142 giá vốn, 426 giá bán; kiểm tra trực tiếp bằng truy vấn quan hệ của màn hình hàng hóa khớp toàn bộ 142 dòng. Có 21 đơn vị trống dùng `cái`, 20 tồn kho âm được giữ nguyên, 16 giá chở đi và 15 giá sĩ trống dùng 0. Tên trùng được giữ riêng theo dòng. SHA-256 nguồn: `ccf697556214766e9a5c132d6375123d2e82751bc5c731b2d031fc7cc8ed6947`.

Đợt nhập phát hiện quan hệ `product_costs` trả về object (khóa chính là `product_id`), đã sửa đọc giá vốn cho danh sách và form chỉnh sửa. Kiểm thử hồi quy chạy bằng `npm test`. Việc đối chiếu dữ liệu dùng quyền quản trị; chưa xác minh màn hình trong phiên đăng nhập của người dùng hoặc triển khai bản sửa giao diện.

## Tài liệu giao diện

Xem [docs/design-system.md](docs/design-system.md) để sử dụng token màu, Roboto và các thành phần styling chung.

## Danh mục khách hàng

- `/management/customers`: danh sách 20 khách/trang; tìm theo tên, điện thoại, địa chỉ; thêm, sửa và xóa có xác nhận. Tên bắt buộc, SĐT/địa chỉ có thể trống theo dữ liệu nguồn. Điện thoại lưu dạng text để giữ số 0 đầu.
- Admin có `customers.read` và `customers.manage`; nhân viên bán hàng được tra cứu. Quyền thêm/sửa/xóa cấp qua vai trò tùy chỉnh; mọi truy vấn trình duyệt chịu RLS. RPC `search_customers` dùng security invoker và tìm chuỗi nguyên văn, không nội suy bộ lọc từ dữ liệu nhập.
- Quầy bán gợi ý tối đa 8 khách từ toàn bộ danh mục, hỗ trợ mũi tên/Enter/Escape. Chọn khách tự điền SĐT và địa chỉ; vẫn có thể nhập khách lẻ hoặc sửa thông tin cho hóa đơn hiện tại. Nhập tại quầy không tự tạo khách trong danh mục.
- Hóa đơn lưu ảnh chụp `customer_name`, `customer_phone`, `customer_address` khi thanh toán. In tạm, in sau thanh toán và in lại hiển thị cả ba trường. Sửa/xóa danh mục không thay đổi hóa đơn đã lưu. Hóa đơn cũ chưa có liên hệ hiển thị dấu `—`.
- Migration `20261006085654_customer_directory.sql` đã áp dụng lên project `ttumcjyifxgziwvjfrlv`; phiên bản file đồng bộ với lịch sử migration cloud. RPC checkout vẫn nhận được bộ tham số của client cũ nhờ giá trị mặc định.

### Nhập khách hàng từ Excel

```powershell
python scripts/extract-customer-seed.py <source.xlsx> <seed.json>
node --env-file=.env.local scripts/seed-customers.mjs <seed.json>
node --env-file=.env.local scripts/seed-customers.mjs <seed.json> --execute
node --env-file=.env.local scripts/seed-customers.mjs <seed.json> --verify
```

Chỉ đọc 3 cột `Tên khách hàng`, `Điện thoại`, `Địa chỉ`. Bỏ khoảng trắng đầu/cuối và giữ dữ liệu thiếu trống; không suy đoán SĐT từ tên. Giữ riêng khách trùng tên. ID ổn định theo SHA-256 file và số dòng; chạy lại cùng nguồn không tạo trùng, không ghi đè khách đã chỉnh sửa. Mặc định preview, `--execute` ghi từng lô 100, `--verify` đối chiếu toàn bộ trường. Khi lỗi giữa chừng, chạy preview bằng cùng JSON trước khi tiếp tục. Dùng service role key trong `.env.local` chỉ ở máy quản trị. Giữ JSON, snapshot và báo cáo ngoài Git vì chứa thông tin khách hàng.

Ngày 06/10/2026 đã seed và đọc lại xác minh đủ **2.577 khách hàng** từ `DanhSachKhachHang_KV06102026-154657-726.xlsx`. Sau khi trim, 984 khách thiếu SĐT, 1.309 khách thiếu địa chỉ. SHA-256: `a0e2e9bd27934b7ed2a29988d71afd1d4c2575291a3a1b7dfaecf7a348fe2556`.

Kiểm chứng: lint, typecheck, 11 unit tests và production build đạt. Phiên Admin trên localhost + Supabase thật đã kiểm tra thêm/sửa/tìm/xóa khách thử, chọn gợi ý bằng Enter, tự điền liên hệ và nội dung/khả năng hiển thị bản in tạm; khách thử đã xóa và đối chiếu lại 2.577 dòng nguồn. `supabase/tests/customer_directory.sql` kiểm tra CRUD Admin, từ chối khách chưa có profile, giới hạn nhân viên, ảnh chụp thông tin khi checkout, retry không trừ kho lần hai và tương thích client cũ; toàn bộ fixture chạy trong transaction rollback. Script SQL cần một Admin đang hoạt động và danh mục đã seed. Không tạo đơn bán thử tồn tại lâu dài.

Security advisors không báo thiếu RLS cho bảng mới. Các cảnh báo còn lại thuộc cấu trúc có sẵn: `touch_updated_at` chưa khóa search_path, các RPC security definer có kiểm tra quyền (bao gồm checkout), và leaked-password protection đang tắt. Xem [function search path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable), [security definer RPC](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Chưa triển khai frontend lên hosting hoặc thử máy in vật lý.
