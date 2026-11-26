# Kiến trúc

(Chỉ ghi những gì đọc được từ code tại thời điểm khởi tạo.)

## Thành phần chính
- Monorepo Turborepo (npm workspaces `apps/**`). Hiện chỉ có `apps/backend` (`@dtc/backend`); `apps/storefront` chưa tồn tại.
- `apps/backend`: ứng dụng Medusa 2.22.7, cấu hình ở `medusa-config.ts` (chỉ `projectConfig`: databaseUrl, CORS, jwtSecret, cookieSecret; chưa khai báo module/plugin tùy biến).
- Extension đã có code: `src/api` (route + middleware), `src/search` (index sản phẩm), `src/lib`, `src/migration-scripts`, `src/scripts`.
- Còn trống (chỉ `.gitkeep`): `src/modules`, `src/workflows`, `src/links`, `src/subscribers`, `src/jobs`. `src/admin` chỉ có cấu hình i18n/tsconfig.

## Luồng chạy chính
- Request tới `:9000` → route file-based của Medusa (`/store/*`, `/admin/*`) → middleware trong `src/api/middlewares.ts`.
- `POST /store/search`: `configureStoreSearch` chỉ cho phép index `product`; index định nghĩa ở `src/search/product.ts`.
  - Index nạp lại khi có event product/variant/option/tag/category (danh sách `PRODUCT_EVENTS`); `seed` dựng toàn bộ từ graph query.
  - Document gồm title, description, handle, thumbnail, category, labels (tag), option_values, trường giá (`helpers/pricing.ts`), `status` và `sales_channel_ids` (chỉ dùng để lọc, không trả về).
- `GET /docs`: Swagger UI; `GET /docs/openapi/{store|admin}` đọc YAML từ `apps/backend/docs/openapi/`.
- `medusa db:migrate` chạy migration của module và các file trong `src/migration-scripts/`:
  `initial-data-seed.ts` (store, region, sales channel, kho, shipping, API key, sản phẩm ban đầu...) và `region-store-policies.ts` (thêm mặc định chính sách vào metadata region).

## Dữ liệu và lưu trữ
- PostgreSQL 17 (docker-compose, volume `dtc_store_pgdata`, mặc định DB `dtc-store-backend`, port 5432).
- Chính sách cửa hàng theo region lưu trong `region.metadata` (`return_window_days`, `shipping_rate`, ...) — định nghĩa ở `src/lib/region-store-policies.ts`.
- Dữ liệu demo: `src/scripts/seed-demo-products.ts` (chạy bằng `medusa exec`).
- `.env.template` có `REDIS_URL` nhưng `medusa-config.ts` chưa dùng. TODO: xác nhận có dùng Redis không.

## Phụ thuộc bên ngoài
- PostgreSQL (bắt buộc, cả khi chạy integration test).
- Swagger UI nạp từ CDN `cdn.jsdelivr.net` (trình duyệt tải, không phải server).
- Chưa thấy cấu hình payment, fulfillment, notification, file provider nào tùy biến. TODO: xác nhận.
