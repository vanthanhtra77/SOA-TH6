# HƯỚNG DẪN CHẠY & BẢO VỆ BÀI THỰC HÀNH SỐ 6 (SOA)
## Kết nối quy trình bán hàng và kiểm thử các dịch vụ

---

## 1. Kiến trúc hệ sinh thái 5 thành phần

| Cổng | Dịch vụ | Bài TH | CSDL riêng |
| :--- | :--- | :--- | :--- |
| `8000` | Auth Service | TH2 | `th2/SOATh2-main/SOATh2-main/database/database.sqlite` |
| `8001` | Product Service | TH3 | `TH3/database/products.sqlite` |
| `8002` | Order Service | TH4 | `TH4/database/orders.sqlite` |
| `8003` | Reporting Service | TH5 | `TH5/database/reports.sqlite` |
| `8004` | Web Client & Swagger UI | TH6 | Không có CSDL (Client điều phối API) |

---

## 2. Khởi chạy hệ thống

1. *(Tùy chọn)* Reset sạch dữ liệu mẫu trước khi demo:
   ```powershell
   cd D:\SOA\TH6
   .\reset_databases.ps1
   ```
2. Khởi chạy toàn bộ 5 dịch vụ cùng lúc:
   ```powershell
   cd D:\SOA\TH6
   .\start_all_services.ps1
   ```

---

## 3. Ba cách kiểm thử theo yêu cầu đề bài

### Cách 1: Kiểm thử trực tiếp trên trình duyệt (Web Client thân thiện)
Mở **`http://127.0.0.1:8004`**:
1. **Đăng nhập:** Dùng tài khoản mẫu `student` / `123456` → nhận JWT Token từ `POST :8000/login`.
2. **Bước 1 (Chọn sản phẩm):** Hệ thống gọi `GET :8001/products`, chọn 1 hoặc nhiều sản phẩm vào giỏ hàng, chỉnh số lượng.
3. **Bước 2 (Đặt hàng & Cập nhật kho):** Nhập `customer_name`, `customer_email` → bấm **Xác nhận đặt hàng**. Hệ thống thực thi tuần tự:
   - `POST :8002/orders` → tạo đơn hàng (`pending`).
   - `POST :8002/order_items` (`skip_stock_deduction: true`) → lưu danh sách `{ product_id, quantity, unit_price }` và tính `total_amount`.
   - `PUT :8001/products/{id}` → cập nhật lại tồn kho mới cho từng sản phẩm (đảm bảo **không trừ kho 2 lần**).
4. **Bước 3 (Thanh toán & Vận chuyển):** Xác nhận dịch vụ thanh toán + vận chuyển bên thứ 3 → gọi `PUT :8002/orders/{id}` với `{ "status": "completed" }`.
5. **Bước 4 (Tạo báo cáo):** Kiểm tra hoặc chỉnh giá vốn (`cost`), bấm **Tạo báo cáo Đơn hàng & Sản phẩm** → gọi `POST :8003/reports/orders` (`auto_create_product_reports: false`) và `POST :8003/reports/products` với danh sách `{ product_id, total_sold, revenue, cost }`.
6. **Bước 5 (Thống kê bán hàng):** Xem KPI tổng quan, biểu đồ Doanh thu – Chi phí – Lợi nhuận, và bấm **Chi tiết** trên từng dòng để gọi `GET :8003/reports/orders/{id}` và `GET :8003/reports/products/{id}`.
7. **Live SOA Trace Console** ở cuối trang ghi lại toàn bộ Method, URL, HTTP Status, thời gian và Request/Response JSON của từng bước.

### Cách 2: Kiểm thử qua Swagger UI
Mở **`http://127.0.0.1:8004/swagger.html`**:
1. Chạy `POST /login` (Port 8000) để lấy `access_token`.
2. Bấm nút **Authorize** ở góc phải, dán `access_token` vào ô `BearerAuth`.
3. Thực thi **Try it out** lần lượt các API từ mục `1. Product Service` → `2. Order Service` → `3. Reporting Service`.

### Cách 3: Kiểm thử qua Postman (Collection Runner)
1. Import file `D:\SOA\TH6\postman\SOA-TH6-Workflow.postman_collection.json` vào Postman.
2. Nhấn **Run collection** để chạy tự động toàn bộ 11 request từ Bước 0 → Bước 5 (các biến `token`, `product_id`, `new_stock`, `order_id`, `order_report_id`, `product_report_id` được tự động truyền giữa các bước và kiểm tra bằng script assertions).

---

## 4. Điểm nhấn nghiệp vụ khi trình bày / bảo vệ
- **Xác thực tập trung (JWT):** Client chỉ đăng nhập 1 lần tại Auth Service (`:8000`), mọi service `:8001`, `:8002`, `:8003` đều tự kiểm tra token thông qua `GET :8000/auth`.
- **Chống trừ kho 2 lần:** Order Service (`:8002`) hỗ trợ cờ `skip_stock_deduction: true` khi được gọi trong quy trình TH6 (vẫn kiểm tra tồn kho thực tế, sau đó nhường bước trừ kho cho `PUT :8001/products/{id}`), đồng thời giữ nguyên 100% tương thích ngược khi chạy độc lập bài TH4.
- **Chống trùng báo cáo sản phẩm & chặn báo cáo đơn hủy:** Reporting Service (`:8003`) từ chối lập báo cáo cho đơn `cancelled` (HTTP 422), hỗ trợ `auto_create_product_reports: false` khi client gọi riêng `POST /reports/orders` và `POST /reports/products`, và dùng `updateOrCreate` theo `(order_report_id, product_id)`.
