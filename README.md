# DTC Store

Backend thương mại điện tử cho dự án DTC Store. Xây dựng trên [Medusa](https://docs.medusajs.com), một framework commerce mã nguồn mở (MIT) viết bằng Node.js/TypeScript.

## Công nghệ

- Node.js 22+
- PostgreSQL 17 (chạy bằng Docker Compose)
- Medusa 2.x làm framework (API, Admin dashboard, các module commerce)
- Turborepo + npm workspaces

## Cấu trúc

```text
apps/
└── backend/      # API routes, workflows, modules tùy biến, admin extensions
docker-compose.yml  # PostgreSQL cho môi trường dev
```

Storefront chưa có. Có thể thêm sau vào `apps/storefront`.

## Chạy dự án trên máy local

Yêu cầu: Node.js 22+, Docker Desktop.

1. Cài dependencies:

```bash
npm install
```

2. Tạo file môi trường (nếu chưa có):

```bash
cp apps/backend/.env.template apps/backend/.env
```

3. Khởi động PostgreSQL:

```bash
docker compose up -d
```

4. Chạy migration (đồng thời tạo dữ liệu cửa hàng ban đầu) và tạo tài khoản admin:

```bash
cd apps/backend
npx medusa db:migrate
npx medusa user -e admin@example.com -p <mat-khau>
cd ../..
```

5. Chạy backend:

```bash
npm run backend:dev
```

- API: http://localhost:9000
- Admin dashboard: http://localhost:9000/app

## Lệnh thường dùng

| Lệnh | Mô tả |
|------|-------|
| `npm run backend:dev` | Chạy backend ở chế độ dev (http://localhost:9000, admin /app) |
| `npm run backend:migrate` | Chạy migration database |
| `npm run backend:user` | Tạo tài khoản admin |
| `npm run backend:seed-demo` | Nạp 50 sản phẩm demo mẫu |
| `npm run build` | Build toàn bộ dự án |
| `npm run lint` | Kiểm tra lint toàn bộ |

## Biến môi trường

Cấu hình trong `apps/backend/.env` (mẫu ở `apps/backend/.env.template`):

| Biến | Mô tả |
|------|-------|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL |
| `JWT_SECRET`, `COOKIE_SECRET` | Khóa bí mật. Phải đổi khi deploy |
| `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS` | Danh sách origin được phép gọi API |

## Tài liệu Medusa

- [Documentation](https://docs.medusajs.com)
- [Commerce modules](https://docs.medusajs.com/resources/commerce-modules)

## Giấy phép

Dự án dựa trên mã nguồn Medusa, phát hành theo giấy phép MIT. Xem [LICENSE](./LICENSE).
