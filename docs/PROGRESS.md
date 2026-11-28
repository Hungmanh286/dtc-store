# Tiến độ (cập nhật: 2026-11-26)

## Đang làm
Vừa khởi tạo khung project (bootstrap xong). Chưa có tính năng nào đang làm dở.
Đang chờ chủ project trả lời 5 câu hỏi TODO (xem "Vấn đề còn mở").

## Đã xong gần đây
- `CLAUDE.md`: giữ dòng cũ trỏ tới AGENTS.md, bổ sung tổng quan, lệnh npm, phần chỉ có trong code, lưu ý riêng.
- `docs/ARCHITECTURE.md`: kiến trúc đọc từ code (search index, Swagger docs, migration-scripts, region metadata).
- `docs/PROGRESS.md`: file này.
- `docs/decisions/README.md`: quy ước đặt tên `NNN-ten-quyet-dinh.md` + Mẫu D.
- `.gitignore`: thêm `CLAUDE.local.md`.
- Lịch sử git: `cae145d` (route OpenAPI + Swagger UI), `d939fff` (khởi tạo Medusa 2.x).

## Quyết định đã chốt
- Package manager: npm (`packageManager: npm@11.20.0`); không tạo lockfile thứ hai.
- Chưa có quyết định kiến trúc nào trong `docs/decisions/`.

## Vấn đề còn mở
- Code style không thống nhất: AGENTS.md ghi "không `;`, nháy kép", nhưng `middlewares.ts`, `api/docs/*` dùng nháy đơn, còn `search/`, `lib/`, `migration-scripts/` có `;`. Chuẩn chính thức? Có thêm Prettier config không?
- `REDIS_URL` có trong `.env.template` nhưng `medusa-config.ts` chưa dùng. Có dùng Redis không?
- Chưa thấy cấu hình payment, fulfillment, notification, file provider. Dùng nhà cung cấp nào?
- UI là repo riêng `D:\dev\nep-homepage` (React + Vite, :5173), không nằm trong monorepo này. Mới nối thật phần sản phẩm; giỏ hàng/auth/checkout còn mock. Hướng dẫn nối: `docs/API-INTEGRATION.md`. Đã làm (2026-11-29): API đổi mật khẩu/newsletter/liên hệ (module `engagement`, đã migrate), subscriber mail reset mật khẩu, script seed `src/scripts/seed-nep-store.ts` (đã chạy trên DB dev: region VND, vận chuyển, 8 sản phẩm, NEP10/CHAO50), 27 integration test đạt. Thanh toán: COD + chuyển khoản chạy được và có test (xác nhận thu tiền/hoàn tiền trong Admin), xem docs mục 13. Còn lại: restart backend để nạp module mới + đồng bộ search index; provider email thật (hiện chỉ log); MoMo/thẻ cần provider tuỳ biến; review/wishlist (docs mục 11.4-11.5); ảnh sản phẩm; session UI đã tạo customer/cart/2 đơn test trong DB dev.
- `apps/backend/.env.template` có thay đổi chưa commit (chỉ khác line ending LF/CRLF): commit hay hoàn tác?
- `src/search/product.ts` có TODO: price list, link sales channel, category batch link chưa bắn event nên index có thể lệch dữ liệu.
- Các file bootstrap (CLAUDE.md, docs/, .gitignore) chưa được commit.

## Bước tiếp theo
1. Trả lời 5 câu hỏi ở "Vấn đề còn mở"; ghi kết quả quan trọng vào `docs/decisions/`.
2. Xem lại `git status`, quyết định xử lý `.env.template`, rồi commit các file bootstrap (dùng /commit).
3. Thống nhất code style, cập nhật AGENTS.md/CLAUDE.md cho khớp.
4. Chọn tính năng đầu tiên để xây (module/workflow tùy biến) và lên kế hoạch trước khi code.
