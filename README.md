# BÀI THỰC HÀNH SỐ 6 — KẾT NỐI QUY TRÌNH VÀ KIỂM THỬ CÁC DỊCH VỤ (SOA)

Ứng dụng kết nối trọn bộ quy trình bán hàng trên 4 Microservices đã xây dựng ở các bài thực hành trước:

- **TH2 — Auth Service** (`http://127.0.0.1:8000`): Đăng nhập JWT (`POST /login`), xác thực token (`GET /auth`).
- **TH3 — Product Service** (`http://127.0.0.1:8001`): Lấy danh sách sản phẩm (`GET /products`), cập nhật tồn kho (`PUT /products/{id}`).
- **TH4 — Order Service** (`http://127.0.0.1:8002`): Tạo đơn (`POST /orders`), thêm sản phẩm (`POST /order_items`), cập nhật trạng thái (`PUT /orders/{id}`).
- **TH5 — Reporting Service** (`http://127.0.0.1:8003`): Tạo báo cáo (`POST /reports/orders`, `POST /reports/products`) và thống kê (`GET /reports/orders`, `/orders/{id}`, `/products`, `/products/{id}`).
- **TH6 — Web Client & Swagger UI** (`http://127.0.0.1:8004`): Giao diện bán hàng thân thiện, Nhật ký gọi API trực tiếp và Swagger UI.

## Khởi chạy nhanh

```powershell
cd D:\SOA\TH6
.\start_all_services.ps1
```

Sau khi 5 cổng đã hoạt động:
- **Web Client:** `http://127.0.0.1:8004`
- **Swagger UI:** `http://127.0.0.1:8004/swagger.html`
- **Postman Collection:** `D:\SOA\TH6\postman\SOA-TH6-Workflow.postman_collection.json`
- **Tài khoản mẫu:** `student` / `123456` (Base64: `MTIzNDU2`)

Xem hướng dẫn chi tiết & kịch bản kiểm thử tại [HUONG_DAN.md](HUONG_DAN.md).
