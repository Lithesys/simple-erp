# Cache query trên trình duyệt

## Hiện trạng trước khi đổi

- `@tanstack/react-query` chỉ giữ kết quả trong RAM: mặc định `staleTime` 30 giây, `gcTime` 5 phút; tải lại trang sẽ mất cache.
- POS đã có IndexedDB riêng cho tìm kiếm, nhưng đồng bộ danh bạ theo thời gian và vẫn có các chỗ gọi `fetchQuery` trực tiếp.
- `product-analysis-cache.ts` là cache `localStorage` riêng, đã có version phía database. Không thay cơ chế đó trong thay đổi này.
- Một số trang quản lý giữ kết quả trong React state. `invalidateQueries()` một mình không buộc trang gọi lại hàm nạp dữ liệu nếu trang không dùng observer query.

## Cách cache hoạt động

Luồng dữ liệu cho các domain được hỗ trợ:

```text
RAM có dữ liệu đúng revision → dùng RAM
RAM miss → đọc IndexedDB
IndexedDB đúng database, tài khoản, quyền, tham số, revision → dùng cache
Cache thiếu hoặc revision đổi → query server qua Supabase RLS → ghi IndexedDB khi revision ổn định
```

React Query vẫn chịu trách nhiệm gộp các request trùng nhau trong cùng tab. IndexedDB giữ envelope gồm schema cache, database, user ID, revision quyền, query key, revision domain, generation dirty, dữ liệu và thời điểm truy cập. `null`, mảng rỗng và kết quả rỗng đều là kết quả hợp lệ. Query key phải chứa đủ filter, search, trang, page size, sort và cột/quyền ảnh hưởng hình dạng dữ liệu.

Domain revision là số `bigint` được gửi thành chuỗi để tránh mất chính xác trong JavaScript. Migration thêm RPC chỉ đọc `get_query_domain_revisions()` và trigger tăng counter sau các thay đổi liên quan. Web nghe thay đổi metadata bằng Supabase Realtime; khi mở ứng dụng, online/focus trở lại và mỗi 60 giây, ứng dụng kiểm tra metadata nhỏ để phát hiện sự kiện bị lỡ. Desktop dùng cùng cơ chế kiểm tra metadata vì gateway desktop không bật Realtime. Payload không được tải lại khi revision chưa đổi.

Khi có thay đổi, ứng dụng đánh dấu domain dirty bền vững trong IndexedDB, invalidate cache RAM và báo cho trang đang mở nạp lại. BroadcastChannel báo các tab khác. Ghi cache chỉ được chấp nhận nếu revision trước/sau query không đổi và generation dirty vẫn giống lúc bắt đầu. Nếu có thay đổi giữa chừng, cache được bỏ qua và lần đọc kế tiếp tải lại.

IndexedDB là tối ưu đọc. Server vẫn thực thi RLS; thao tác ghi, tính giá và kiểm tra tồn kho vẫn phải qua RPC hiện có. Nếu IndexedDB không khả dụng hoặc hết quota, query tiếp tục bằng Supabase. Cache được giới hạn 300 entry hoặc 24 MiB và loại entry ít truy cập nhất trước.

## Domain và query key

| Domain | Nguồn thay đổi làm tăng revision | Query tiêu biểu |
| --- | --- | --- |
| `customers` | `customers` | Danh sách khách theo filter/trang/sort; gợi ý khách; danh bạ POS |
| `catalog` | `products`, `product_prices`, `product_bundle_items`, `price_lists`, `inventory_movements` | Hàng hoá theo filter/trang/sort; giá; danh sách giá; POS; lựa chọn hàng cho nhập hàng |
| `catalog_costs` | `product_costs` | Query hàng hoá/chi tiết/tổng hợp/đơn hàng có dữ liệu giá vốn hoặc lợi nhuận |
| `orders` | `orders`, `order_items`, `order_item_components`, snapshot giá vốn/lợi nhuận | Trang đơn theo filter/trang/sort, tổng hợp, chi tiết, tìm sản phẩm bán |
| `purchases` | `purchase_orders`, `purchase_order_items` | Đơn nhập và chi tiết đơn nhập |
| `access` | `profiles`, `roles` | Chỉ dùng để phát hiện quyền đổi; khi đổi, xóa cache user và yêu cầu xác thực lại dữ liệu |

Cache đơn hàng là theo query key có giới hạn trang/bộ lọc; không tải toàn bộ lịch sử đơn để cache. Data có giá vốn cần cả domain `catalog_costs` trong options của `fetchCachedQuery`. Tránh dùng `true/false` chung chung để suy ra quyền vì boolean trong query key có thể chỉ là filter khác.

## Thêm một query vào cache

Trong client component, dùng `fetchCachedQuery(queryClient, supabase, key, queryFn, options)`. Chọn root query key đã có trong `QUERY_ROOT_DOMAINS` tại `src/lib/query-cache.ts`, hoặc truyền `domains` rõ ràng nếu truy vấn đọc nhiều domain. Key phải đầy đủ mọi tham số ảnh hưởng kết quả. Với dữ liệu nhạy cảm theo quyền, giữ quyền trong key và truyền `permissionScope` nếu quyền cụ thể không được biểu diễn bởi revision `access`.

Ví dụ:

```ts
const page = await fetchCachedQuery(
  queryClient,
  supabase,
  ["customers", search, pageIndex, pageSize, sort.key, sort.direction],
  async () => {
    const result = await supabase.rpc("search_customers", {
      p_query: search,
      p_offset: pageIndex * pageSize,
      p_limit: pageSize,
      p_sort: sort.key,
      p_direction: sort.direction,
    });
    if (result.error) throw result.error;
    return result.data;
  },
  { domains: ["customers"] },
);
```

Mutations continue to invalidate canonical query roots (for example `customers`, `products`, `orders`). The shared invalidation bridge marks the matching IndexedDB domain dirty too. For state-driven screens, subscribe using `useQueryDomainRevision(domain)` and include that value in the effect dependencies that reloads the screen. Never use cached data as proof that a write succeeded.

Do not persist sessions, access tokens, service keys, account administration results, or an incomplete product catalogue marked as complete. Keep query functions behind the existing Supabase client and RLS. Do not put all QueryClient data into IndexedDB indiscriminately.

## Migration và kiểm tra khi triển khai

Migration hiện có: `supabase/migrations/20261202013153_query_domain_revisions.sql`. Rollback để tham khảo/khôi phục thủ công nằm trong `supabase/rollbacks/20261202013153_query_domain_revisions.sql`; rollback sẽ khiến các cache dựa trên revision không còn hợp lệ, vì vậy sau khi rollback cần xóa IndexedDB cache hoặc triển khai migration lại.

1. Tạo backup database và áp dụng migration theo quy trình deploy hiện tại của dự án; desktop runtime tự nhận migration qua installer database khi kết nối/cập nhật database.
2. Xác nhận RPC trả về `access` và chỉ trả các domain mà session hiện tại được phép đọc. Xác nhận một thay đổi ở từng bảng phụ thuộc làm tăng counter tương ứng.
3. Mở trang khách, hàng hoá, POS và đơn hàng; query lần đầu phải gọi payload server rồi ghi cache. Tải lại cùng trang với cùng filter: chỉ đọc metadata và IndexedDB, không tải lại payload nếu version chưa đổi.
4. Sửa dữ liệu qua giao diện hoặc từ session khác: domain tương ứng phải cập nhật trang đang mở và cache IndexedDB; filter/trang không liên quan chỉ reload payload khi người dùng mở hoặc query chúng.
5. Kiểm tra admin và nhân viên: đổi quyền phải làm mất cache cũ trước khi hiện dữ liệu; giá vốn/lợi nhuận chỉ được cache cho session có quyền.
6. Kiểm tra mất kết nối, quay lại online, đổi database desktop, nhiều tab, IndexedDB bị từ chối/quota đầy. Khi backend metadata chưa triển khai, cache persistent không được xem là xác nhận mới và query rơi về server.

Migration chỉ được thêm vào repo trong bước này; chưa có tác động nào lên database remote. Kiểm tra hai vai trò nên dùng các luồng chỉ đọc theo `docs/testing.md`.
