# CLAUDE.md

Read [AGENTS.md](./AGENTS.md) — it holds this project's directory structure, commands, conventions, and off-limits paths. Follow it for all work in this repository.

## Tổng quan
- Mục đích: backend thương mại điện tử DTC Store (API + Admin dashboard) trên Medusa 2.x. Storefront chưa có.
- Stack: Node.js 22.23+, TypeScript, Medusa 2.22.7, PostgreSQL (Docker Compose), Turborepo + npm workspaces.
- Kiến trúc: `docs/ARCHITECTURE.md` (đọc khi cần)
- Tiến độ hiện tại: `docs/PROGRESS.md`
- Quyết định lớn: `docs/decisions/`

## Lệnh (package manager: npm, theo `packageManager` trong package.json)
- Cài đặt: `npm install`; DB: `docker compose up -d`; migrate: `npm run backend:migrate`
- Chạy dev: `npm run backend:dev` (API :9000, admin `/app`, Swagger `/docs`)
- Test: `cd apps/backend && npm run test:unit` (và `test:integration:http` / `:modules`, cần PostgreSQL chạy)
- Lint: `npm run lint`
- Chi tiết lệnh khác: xem AGENTS.md

## Phần chỉ có trong code, AGENTS.md chưa nói
- `apps/backend/src/search/`: index tìm kiếm sản phẩm (`defineSearchIndex`), route `/store/search` cấu hình ở `src/api/middlewares.ts`.
- `apps/backend/src/lib/region-store-policies.ts`: giá trị chính sách (đổi trả, ship) lưu trong `metadata` của region; `migration-scripts/region-store-policies.ts` thêm mặc định cho region thiếu.
- `apps/backend/src/api/docs/`: Swagger UI + phục vụ `apps/backend/docs/openapi/{store,admin}.yaml`. Swagger UI tải JS từ CDN jsdelivr.
- `src/api/{store,admin}/custom/route.ts`: route mẫu của starter.

## Quy ước code
- Code hiện tại KHÔNG thống nhất với AGENTS.md: `middlewares.ts`, `api/docs/*` dùng nháy đơn + không `;`; `search/`, `lib/`, `migration-scripts/` dùng nháy kép + có `;`. TODO: xác nhận chuẩn chính thức.

## Lưu ý riêng
- `apps/backend/.env` có thật (đã gitignore): không đọc/in giá trị. Sửa `.env.template` khi thêm biến.
- `apps/backend/.env.template` đang có thay đổi chưa commit (khác về line ending, CRLF/LF).
- Thay đổi search index, migration, hoặc workflow ảnh hưởng dữ liệu: dùng plan mode.
- `search/product.ts` có TODO về sự kiện price list/liên kết chưa bắn event: index có thể lệch dữ liệu.
