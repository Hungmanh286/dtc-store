# Hướng dẫn tích hợp UI NẾP (`nep-homepage`) với DTC Store backend

Tài liệu này viết **theo luồng của UI** (React + Vite, `D:\dev\nep-homepage`, chạy ở `http://localhost:5173`),
không phải reference đầy đủ. Reference từng endpoint nằm ở:
- Swagger UI: `http://localhost:9000/docs`
- `apps/backend/docs/openapi/store.yaml` (Store API), `admin.yaml` (Admin API)

> Ngày khảo sát: 2026-11-29. Nội dung "Hiện trạng" dựa trên việc đọc mã nguồn UI do dev server phục vụ
> và gọi thử backend. Các luồng ở mục 4–9 **chưa được chạy end-to-end**; tên hàm SDK đã đối chiếu với
> `@medusajs/js-sdk@2.22.7`, body request đối chiếu với `store.yaml`.

---

## 1. Hiện trạng: cái gì đã nối, cái gì còn mock

| Chức năng UI | Trạng thái | Nơi trong UI |
|---|---|---|
| Danh sách / chi tiết sản phẩm | **Đã nối Medusa** (`sdk.store.product.list`) | `src/services/products.js`, `productMapper.js` |
| Region | **Đã nối** (`sdk.store.region.list`) | `services/products.js` |
| Tìm kiếm, lọc, sắp xếp | Làm **phía client** trên danh sách đã tải | `createCatalog()` |
| Giỏ hàng | Mock: `localStorage` (`nep.cart`) | `context/CartContext.jsx` |
| Mã giảm giá | Mock: `NEP10`, `CHAO50` cứng trong code | `data/checkout.js` |
| Phí ship, phương thức thanh toán | Mock: danh sách cứng | `data/checkout.js` |
| Đặt hàng (`placeOrder`) | Mock | `pages/CheckoutPage.jsx` |
| Đăng nhập / đăng ký / quên MK | Mock (`DEMO_USER`) | `services/auth.js` |
| Tài khoản, địa chỉ, đơn hàng | Mock | `data/account.js`, `pages/account/*` |
| Newsletter, form liên hệ | Mock | `services/forms.js` |
| Bộ sưu tập, bài viết, nội dung trang chủ | Dữ liệu tĩnh trong `src/data/*` | — |

**Điều này nghĩa là**: UI đã có sẵn `sdk` ở `src/lib/medusa.js`. Mọi tích hợp mới chỉ cần thay thân hàm
mock bằng gọi `sdk.*`, **không cần cài thêm thư viện** (`@medusajs/js-sdk` đã có trong UI).

### Dữ liệu backend
Đã có script seed `apps/backend/src/scripts/seed-nep-store.ts` (region VND, vận chuyển, danh mục, sản phẩm NẾP, mã giảm giá):
xem **mục 12**. Trước khi seed, backend chỉ có region EUR và 4 sản phẩm demo, nên UI (ưu tiên region `vnd`) rơi về EUR
trong khi `formatPrice` luôn thêm hậu tố `₫`. Giá trong Medusa 2.x lưu theo đơn vị chính (VND: `695000` = 695.000₫).

---

## 2. Thiết lập kết nối

### UI (`D:\dev\nep-homepage\.env`)
```
VITE_MEDUSA_URL=http://localhost:9000
VITE_MEDUSA_PUBLISHABLE_KEY=pk_...     # lấy ở Admin → Settings → Publishable API Keys
```
UI đã cấu hình sẵn hai biến này. **Không commit giá trị key vào docs/git.**
Key phải được gắn **Sales Channel** có chứa sản phẩm, nếu không `/store/products` trả rỗng.

### Backend (`apps/backend/.env`)
`STORE_CORS` phải chứa `http://localhost:5173`. Đã kiểm tra: preflight từ origin 5173 tới `/store/products`
trả `204` kèm `Access-Control-Allow-Origin: http://localhost:5173` → CORS Store đang hoạt động.
Khi dùng đăng nhập khách hàng, thêm origin này vào `AUTH_CORS` nếu chưa có (`.env.template` đã có 5173 trong cả hai).
Sau khi sửa `.env` phải restart backend.

### Header bắt buộc cho mọi request `/store/*`
`x-publishable-api-key: <key>` — `sdk` tự gắn. Thiếu key, lỗi trả về là lỗi publishable key chứ không phải 401.

---

## 3. Sản phẩm (đã nối)

```js
const { regions } = await sdk.store.region.list()
const { products, count } = await sdk.store.product.list({
  region_id,                       // BẮT BUỘC để có calculated_price
  fields: "*variants.calculated_price,+variants.inventory_quantity,*variants.options,*options,*categories,*collection,*tags,*images,+metadata",
  limit: 100, offset: 0,
})
```

### Quy ước dữ liệu sản phẩm trên Medusa (đã định nghĩa trong `productMapper.js`)
| Trường UI | Lấy từ Medusa |
|---|---|
| `slug` | `handle` |
| `detail` | `subtitle` |
| `material` | `material` |
| `type` | `categories[0].handle` — một trong `ao-thun`, `hoodie`, `ao-khoac`, `quan`, `phu-kien` |
| `collectionSlug` | `collection.handle` |
| `isNew` | có tag `new-arrival` |
| `colors` / `sizes` | option tên `Color` / `Size` (không phân biệt hoa thường) |
| Mã hex màu | `metadata.color_hexes` dạng `{ "Đen nhám": "#111111" }` |
| `tag, gender, popularity, rating, reviewCount, short_description, fit, highlights[], care[]` | `metadata` |
| `price` / `compareAtPrice` | variant có giá thấp nhất; `compareAtPrice` chỉ có khi `original_amount > calculated_amount` |

Khi nhập sản phẩm vào Admin phải theo đúng quy ước này, nếu không mapper rơi về giá trị mặc định
(`Mặc định`, `Một cỡ`, ảnh placeholder).

### Tìm kiếm, lọc, sắp xếp: backend ĐÃ có `POST /store/search`
UI hiện tải hết sản phẩm rồi lọc ở client (hợp lý khi catalog nhỏ). Backend có sẵn route tìm kiếm
(index `product`, cấu hình ở `src/api/middlewares.ts`, index ở `src/search/`). **Đã gọi thử trên backend đang chạy**, body đúng là:

```js
const res = await fetch(`${VITE_MEDUSA_URL}/store/search`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-publishable-api-key": KEY },
  body: JSON.stringify({
    queries: [{
      entity: "product",                              // bắt buộc
      filters: {                                      // `q` nằm TRONG filters
        q: "áo",
        option_values: ["Size:S"],                    // lọc theo option: "<Tên option>:<giá trị>"
        min_price_eur: { $lte: 12 },                  // lọc giá (theo từng tiền tệ, xem bên dưới)
      },
      pagination: { skip: 0, take: 20, order: { min_price_eur: "asc" } },
      search_options: { facets: ["option_values"] },  // đếm số lượng theo size/màu cho bộ lọc
    }],
  }),
})
// → { results: [{ hits: [{ id, document: {...} }], metadata: { skip, take, count } }] }
```
Trường trong `document` (theo `src/search/product.ts`): `id, title, description, handle, thumbnail, created_at,
category[], labels[], option_values[]` (ví dụ `["Size:S","Color:Red"]`), và các trường giá theo tiền tệ
`min_price_<cur>, max_price_<cur>, original_price_<cur>, on_sale_<cur>`.

Hạn chế quan trọng:
- **Giá chỉ có cho `eur` và `usd`** (`PRICE_CURRENCIES` trong `src/search/helpers/pricing.ts`). Dùng VND phải thêm `"vnd"`
  vào đó (và `SEARCH_PRICE_CURRENCIES` phía storefront theo chú thích trong code). Đây là đổi schema index, reindex ở lần
  khởi động sau → làm trong plan mode.
- Index **không có** `popularity`, `rating`, `gender`, nên sắp xếp "bán chạy", lọc giới tính hiện chưa làm được bằng route này
  (UI đang lấy từ `metadata`). Muốn có thì thêm field vào `src/search/product.ts`.
- Tìm kiếm tiếng Việt: **đã kiểm chứng** trên dữ liệu NEP, tìm có dấu và không dấu cho cùng kết quả (`áo gió` và `ao gio` đều ra 2 sản phẩm; `Chợ Đêm` và `cho dem` đều ra `tee-cho-dem`), và lọc `option_values: ["Color:Đen nhám"]` chạy đúng với giá trị có dấu. Khi tự thử bằng `curl` trên Windows Git Bash, ký tự tiếng Việt bị hỏng qua shell và cho kết quả 0 sai: hãy thử bằng Node hoặc trình duyệt.
- Index có thể lệch dữ liệu khi sửa price list / liên kết sales channel (các TODO trong `product.ts`).

---

## 4. Giỏ hàng (thay `CartContext` mock)

**Khó khăn chính**: UI định danh dòng hàng bằng `productId|color|size`, còn Medusa dùng **`variant_id`**.
Mapper hiện **bỏ** variants khỏi object sản phẩm, nên cần giữ lại, ví dụ `variants: [{ id, color, size, inStock }]`,
rồi tìm variant khớp `(color, size)` khi thêm vào giỏ.

```js
// Tạo giỏ (lưu cart.id vào localStorage, ví dụ "nep.cartId")
const { cart } = await sdk.store.cart.create({ region_id })

// Thêm / sửa / xoá dòng
await sdk.store.cart.createLineItem(cartId, { variant_id, quantity })
await sdk.store.cart.updateLineItem(cartId, lineId, { quantity })
await sdk.store.cart.deleteLineItem(cartId, lineId)

// Lấy lại giỏ khi tải trang
const { cart } = await sdk.store.cart.retrieve(cartId)
```
Tổng tiền (`cart.subtotal`, `discount_total`, `shipping_total`, `total`) **do server tính** → bỏ
`calcDiscount` / `unitPrice * quantity` ở client để tránh lệch.

### Mã giảm giá
Thay `PROMO_CODES` cứng bằng promotion thật:
1. Admin → Promotions: tạo `NEP10` (10%) và `CHAO50` (cố định 50.000₫).
2. Áp mã: `POST /store/carts/{id}/promotions` với body `{ "promo_codes": ["NEP10"] }`
   (hoặc `sdk.store.cart.update(cartId, { promo_codes: [...] })`).
3. Mã sai: API trả lỗi → hiển thị `message` hiện có ("Mã giảm giá không hợp lệ…").

---

## 5. Thanh toán / đặt hàng (thay `placeOrder`)

Thứ tự gọi:

| Bước | Gọi | Ghi chú |
|---|---|---|
| 1 | `sdk.store.cart.update(cartId, { email, shipping_address, billing_address })` | xem bảng địa chỉ bên dưới |
| 2 | `sdk.store.fulfillment.listCartOptions({ cart_id })` | thay `SHIPPING_METHODS` cứng; trả các shipping option kèm giá |
| 3 | `sdk.store.cart.addShippingMethod(cartId, { option_id })` | |
| 4 | `sdk.store.payment.listPaymentProviders({ region_id })` | thay `PAYMENT_METHODS` cứng |
| 5 | `sdk.store.payment.initiatePaymentSession(cart, { provider_id })` | |
| 6 | `sdk.store.cart.complete(cartId)` | xem kết quả bên dưới |

Kết quả bước 6 (theo `store.yaml`): `{ type: "order", order }` khi thành công; `{ type: "cart", cart, error }` khi lỗi.
Thành công → `navigate("/dat-hang-thanh-cong", { state: { orderId: order.id } })` và xoá `cartId` đã lưu.

### Map form địa chỉ UI → Medusa
| UI | Medusa `shipping_address` |
|---|---|
| `fullName` | `first_name` + `last_name` (tách họ/tên, hoặc để cả tên ở `first_name`) |
| `phone` | `phone` |
| `street` | `address_1` |
| `ward` (quận/huyện, phường/xã) | `address_2` |
| `province` | `province` (và/hoặc `city`) |
| — | `country_code: "vn"` — **bắt buộc**, và `vn` phải thuộc region của giỏ |
| `note` | `cart.metadata.note` |

### Phía backend cần có trước khi bước 2–5 chạy được
- Shipping option cho region VND (ví dụ "Giao tiêu chuẩn", "Giao nhanh trong ngày") gắn Stock Location + Fulfillment Set.
- Payment provider cho region. **COD và chuyển khoản** dùng được provider thủ công có sẵn của Medusa (không thu tiền thật,
  chỉ ghi nhận; chuyển khoản thì UI tự hiện thông tin tài khoản sau khi đặt, đúng như `PAYMENT_METHODS` mô tả).
  **MoMo, thẻ Visa/Mastercard** cần payment provider tuỳ biến (code mới, có thể kèm SDK của cổng thanh toán →
  dependency mới, cần bàn và duyệt trước khi cài). Giai đoạn đầu nên chỉ hiện COD + chuyển khoản.
- Điều kiện miễn phí ship (`freeAbove: 999000`) trong UI hiện là logic client; trên Medusa dùng giá có điều kiện của shipping option.

---

## 6. Tài khoản khách hàng (thay `services/auth.js`)

```js
// Đăng ký: tạo identity rồi tạo customer
await sdk.auth.register("customer", "emailpass", { email, password })
await sdk.store.customer.create({ email, first_name, last_name, phone })

// Đăng nhập (SDK tự lưu JWT, các request sau tự gắn Authorization)
await sdk.auth.login("customer", "emailpass", { email, password })
const { customer } = await sdk.store.customer.retrieve()

await sdk.auth.logout()
```

| Chức năng | Gọi |
|---|---|
| Quên mật khẩu | `sdk.auth.resetPassword("customer", "emailpass", { identifier: email })` (body `{identifier}` theo `store.yaml`) |
| Đặt lại mật khẩu từ link | `sdk.auth.updateProvider("customer", "emailpass", { password }, token)` |
| Cập nhật hồ sơ | `sdk.store.customer.update({ first_name, last_name, phone, metadata: { birthday, gender, newsletter } })` |
| Địa chỉ | `sdk.store.customer.listAddress / createAddress / updateAddress / deleteAddress` (`/store/customers/me/addresses`) |

Ghi chú:
- Medusa không có trường `birthday`, `gender`, `newsletter` → lưu vào `customer.metadata`.
- Email reset password: **đã có subscriber** (`src/subscribers/customer-password-reset.ts`) tạo link
  `<STOREFRONT_URL>/dat-lai-mat-khau?token=<token>` (mặc định `http://localhost:5173`). Provider mail hiện là `local`
  nên link chỉ được **in ra console của backend**, chưa gửi mail thật (xem 11.7). UI đặt lại mật khẩu bằng
  `sdk.auth.updateProvider("customer", "emailpass", { password }, token)` với `token` lấy từ query của link.
- Sau khi đăng nhập, gắn giỏ với khách: `POST /store/carts/{id}/customer` (hoặc `sdk.store.cart.transferCart`).
- `RequireAuth` có thể dựa vào `sdk.store.customer.retrieve()` thành công/thất bại thay vì cờ `nep.user`.

---

## 7. Đơn hàng của tôi

```js
const { orders } = await sdk.store.order.list({ limit: 20, offset: 0, order: "-created_at" })  // cần đăng nhập
const { order }  = await sdk.store.order.retrieve(id, { fields: "*items,*shipping_address,*fulfillments" })
```
`ORDER_STATUS` của UI (`pending / processing / shipping / delivered / cancelled`) **không trùng** trạng thái Medusa
(`order.status` + `fulfillment_status` + `payment_status`). Cần một hàm map, gợi ý:

| UI | Điều kiện (đề xuất, cần xác nhận khi có dữ liệu thật) |
|---|---|
| `cancelled` | `order.status === "canceled"` |
| `delivered` | `fulfillment_status === "delivered"` |
| `shipping` | `fulfillment_status` là `shipped` / `partially_shipped` |
| `processing` | `fulfillment_status` là `fulfilled` / `partially_fulfilled`... |
| `pending` | còn lại |

---

## 8. Form newsletter / liên hệ và các API tuỳ biến khác

Medusa Store API **không có** endpoint cho những chức năng này. Hợp đồng (contract) đề xuất nằm ở **mục 11**.
Hiện **chưa có dòng code backend nào** cho chúng; UI vẫn là mock.

---

## 9. Lỗi thường gặp

| Triệu chứng | Nguyên nhân thường gặp |
|---|---|
| Lỗi publishable key khi gọi `/store/*` | Thiếu `VITE_MEDUSA_PUBLISHABLE_KEY` hoặc chưa restart `vite` sau khi đổi `.env` |
| Console báo CORS | Origin UI không có trong `STORE_CORS` / `AUTH_CORS`; chưa restart backend |
| `products` rỗng dù đã có sản phẩm | Key chưa gắn Sales Channel chứa sản phẩm, hoặc sản phẩm chưa `published` |
| Giá = 0 / không có `calculated_price` | Thiếu `region_id` trong request, hoặc variant chưa có giá cho tiền tệ của region |
| `Backend chưa có region nào` | Chưa tạo region trong Admin |
| Màu/size hiện "Mặc định"/"Một cỡ" | Sản phẩm không có option tên `Color`/`Size` |
| `complete` trả `type: "cart"` + `error` | Thiếu shipping method, payment session, hoặc hết hàng (tồn kho) |

---

## 10. Thứ tự làm đề xuất
1. Backend: tạo region VND (+`vn`), shipping option, nhập sản phẩm NẾP theo quy ước mục 3, tạo promotion.
2. UI: giữ `variants` trong mapper → giỏ hàng thật (mục 4).
3. UI: checkout với COD + chuyển khoản (mục 5).
4. UI: auth + tài khoản + đơn hàng (mục 6–7).
5. Backend: chọn provider email thật (mục 11.7); sau đó review (11.4), wishlist (11.5). Đổi mật khẩu, newsletter, liên hệ (11.1–11.3) đã xong.
6. Cổng thanh toán MoMo/thẻ và GHN (mục 11.8–11.9).

---

## 11. API tuỳ biến

Đây là những thứ Store API v2 không có.

| Mục | Trạng thái |
|---|---|
| 11.1 Đổi mật khẩu | **Đã triển khai và có test** |
| 11.2 Newsletter | **Đã triển khai và có test** (mail mới chỉ được ghi log, xem 11.7) |
| 11.3 Form liên hệ | **Đã triển khai và có test** (mail mới chỉ được ghi log, xem 11.7) |
| 11.4 – 11.10 | Đề xuất, chưa triển khai |

Quy ước chung: route ở `apps/backend/src/api/store/<path>/route.ts`, logic nằm trong workflow `src/workflows/`,
body validate bằng zod trong `src/api/middlewares.ts`. Lỗi trả theo định dạng Medusa `{ type, message }`.
Gọi từ UI bằng `sdk.client.fetch(path, { method: "POST", body })`: SDK tự gắn publishable key và token đăng nhập.

### Để chạy phần đã triển khai (làm một lần)
1. `npm run backend:migrate`: tạo 2 bảng mới `newsletter_subscriber`, `contact_message` (migration chỉ thêm bảng).
2. **Restart** `npm run backend:dev`: module mới và cấu hình notification chỉ nạp lúc khởi động.
3. (Tuỳ chọn) đặt `CONTACT_INBOX_EMAIL` và `NEWSLETTER_PROMO_CODE` trong `apps/backend/.env` (đã ghi vào `.env.template`).
4. Tạo promotion `NEP10` trong Admin (10%, đơn đầu tiên). Backend chỉ **gửi** mã, không tạo promotion.

Test: `cd apps/backend && npm run test:integration:http` (cần PostgreSQL chạy; test dùng database tạm, không đụng DB dev).

### 11.1 Đổi mật khẩu (có xác minh mật khẩu cũ) — ĐÃ CÓ
Store API chỉ có luồng *reset bằng token* (`sdk.auth.updateProvider`), không có đổi mật khẩu khi biết mật khẩu cũ.

`POST /store/customers/me/password` (cần đăng nhập: bearer hoặc session của customer)
```json
{ "current_password": "string", "new_password": "string (>= 6 ký tự, khớp UI)" }
```
| Kết quả | Khi nào |
|---|---|
| `200 { "success": true }` | đổi thành công; mật khẩu cũ hết hiệu lực ngay |
| `401` | chưa đăng nhập, hoặc `current_password` sai |
| `400` | thiếu trường / `new_password` ngắn hơn 6 ký tự |
| `429` | quá 5 lần thử trong 15 phút (đếm theo tài khoản, kèm `Retry-After`) |

Cách làm: xác thực lại `emailpass` bằng mật khẩu cũ (và kiểm tra identity đó thuộc đúng customer đang đăng nhập)
rồi mới cập nhật. Mã: `src/workflows/change-customer-password.ts`.
UI: thay `services/auth.js › changePassword` bằng
`sdk.client.fetch("/store/customers/me/password", { method: "POST", body: { current_password, new_password } })`.
Giới hạn đã biết:
- Các token đã cấp trước đó **không** bị thu hồi khi đổi mật khẩu.
- Workflow dùng `customer.email` để tìm tài khoản đăng nhập. Nếu email của customer bị đổi sau khi đăng ký thì sẽ báo nhầm
  "sai mật khẩu hiện tại" (an toàn, nhưng gây nhầm lẫn). Chưa có test cho trường hợp đổi email.

### 11.2 Newsletter (kèm mã giảm 10%) — ĐÃ CÓ
UI hứa: *"tặng 10% cho đơn đầu tiên"* và *"Mã giảm 10% đã nằm trong hộp thư"* (`src/data/home.js`).

`POST /store/newsletter` (không cần đăng nhập, cần publishable key như mọi route `/store`)
```json
{ "email": "a@b.com" }
```
- `200 { "ok": true }` cho mọi email hợp lệ, kể cả email đã đăng ký (không lộ ai đã đăng ký).
- Email được cắt khoảng trắng và đổi sang chữ thường; sai định dạng hoặc dài quá 254 ký tự → `400`.
- Chỉ **lần đăng ký đầu** (hoặc đăng ký lại sau khi huỷ) mới bắn event `newsletter.subscribed` và gửi mail mã giảm giá;
  đăng ký trùng không gửi thêm mail.
- Giới hạn **5 request / phút / IP**, vượt quá → `429` kèm header `Retry-After`.
- Bảng `newsletter_subscriber` có cột `unsubscribed_at` để dành cho tính năng huỷ đăng ký (chưa có endpoint).
Mã: `src/workflows/subscribe-newsletter.ts`, `src/subscribers/newsletter-subscribed.ts`.
UI: thay `services/forms.js › subscribeNewsletter`.

### 11.3 Form liên hệ — ĐÃ CÓ
`POST /store/contact`
```json
{ "name": "string (1-100)", "email": "a@b.com", "phone": "string? (<= 30)", "subject": "string? (<= 150)", "message": "string (1-2000)" }
```
- `200 { "ok": true }`; thiếu `name`/`message`, email sai, hoặc vượt giới hạn độ dài → `400`; giới hạn 5 request / phút / IP (`429`).
- Tin nhắn được lưu vào bảng `contact_message` (cột `status`: `new` | `handled`), sau đó bắn event `contact.received`.
  Nếu `CONTACT_INBOX_EMAIL` được đặt, shop nhận một thông báo email (template `contact-message`); nếu không, backend chỉ log cảnh báo.
- Chưa có màn hình trong Admin để xem tin nhắn: hiện đọc trực tiếp trong DB.
Mã: `src/workflows/submit-contact-message.ts`, `src/subscribers/contact-received.ts`.
UI: thay `services/forms.js › sendContactMessage`.

Rủi ro nghiệp vụ còn mở (cần bạn quyết định): `NEP10` là mã tĩnh, ai cũng đoán được và không có gì giới hạn "một lần cho mỗi
người" ngoài cấu hình Promotion; địa chỉ `+alias` có thể nhận mã nhiều lần; chưa có xác minh email (double opt-in) nên có thể
bị dùng để gửi mail vào địa chỉ người khác. Cách xử lý: giới hạn trong Promotion (campaign budget theo customer) hoặc cấp mã riêng từng subscriber.

Giới hạn tần suất lưu **trong bộ nhớ** từng tiến trình (mất khi restart; nếu chạy nhiều instance thì mỗi instance đếm riêng) và
dựa vào `req.ip`: sau reverse proxy phải cấu hình `trust proxy`, nếu không mọi khách chung một bộ đếm.

### 11.4 Đánh giá sản phẩm (review/rating)
Hiện rating/reviewCount chỉ là `metadata` gõ tay, UI cũng chưa có form viết review.
- `GET /store/products/:id/reviews?limit=&offset=` → `{ reviews: [{ id, rating, title, content, author_name, created_at }], count, average_rating }`
- `POST /store/products/:id/reviews` (cần đăng nhập; nên yêu cầu đã mua sản phẩm) body `{ rating: 1-5, title?, content }`
  → `201 { review }`; mặc định trạng thái chờ duyệt, duyệt trong Admin.
Cần module `review` (model + migration), link với product/customer, route Admin để duyệt. Đây là phần việc lớn nhất trong mục này.

### 11.5 Wishlist đồng bộ theo tài khoản (tuỳ chọn)
Khách vãng lai vẫn dùng `localStorage` (`nep.wishlist`). Khi đăng nhập:
`GET /store/customers/me/wishlist` → `{ product_ids: [] }`; `POST` body `{ product_id }`; `DELETE /store/customers/me/wishlist/:product_id`.
Khi đăng nhập lần đầu, UI gộp wishlist local lên server. Cần bảng/module `wishlist` nhỏ.

### 11.6 Lọc / sắp xếp / tìm kiếm
Đã có `POST /store/search` (xem mục 3), không cần endpoint mới. Chỉ cần: thêm `vnd` vào `PRICE_CURRENCIES`,
thêm field `popularity`/`gender` nếu muốn sắp xếp "bán chạy" và lọc giới tính ở server, và kiểm tra tìm không dấu.

### 11.7 Email giao dịch — MỚI LÀM MỘT PHẦN
Hiện `medusa-config.ts` cấu hình Notification Module với provider **local** cho kênh `email` (và `feed`, giữ mặc định của Medusa).
Provider local **chỉ ghi log, không gửi mail thật**: newsletter và liên hệ đã đi qua đường này nên luồng chạy được, nhưng
không ai nhận mail. Để gửi mail thật: thay mục `local-email` bằng provider thật (Medusa có sẵn gói `@medusajs/notification-sendgrid`
trong `node_modules`; Resend/SMTP cần provider tuỳ biến). Mỗi kênh chỉ được một provider. Chọn nhà cung cấp là quyết định của bạn.

Đã có subscriber cho `auth.password_reset` của customer (link đặt lại mật khẩu, mục 6). Còn thiếu: subscriber cho
`order.placed` (xác nhận đơn), subscriber cho reset mật khẩu của admin, và template nội dung (hiện chỉ truyền dữ liệu thô
như `reset_url`, `promo_code` cho provider).

### 11.8 Thanh toán MoMo / thẻ nội địa
Cần Payment Provider tuỳ biến (module trong `src/modules/`), kèm webhook cổng thanh toán nhận kết quả. UI giữ nguyên
luồng ở mục 5 (`initiatePaymentSession` với `provider_id` tương ứng, rồi chuyển hướng sang trang thanh toán của cổng).
COD và chuyển khoản không cần phần này.

### 11.9 Vận chuyển GHN và free ship ≥ 999.000₫
- Tạo shipping option / Fulfillment Provider tuỳ biến cho GHN; tạo vận đơn khi Admin fulfill đơn, lưu mã vận đơn vào
  fulfillment (`tracking`/`metadata`) để UI hiển thị timeline ở `don-hang/:id`. Timeline thật cần gọi API GHN hoặc nhận webhook.
- Free ship khi tổng ≥ 999.000₫: cấu hình **giá có điều kiện** theo tổng giỏ hàng trên shipping option thay vì logic ở client.
  Cách cấu hình cụ thể trong Admin **chưa kiểm chứng** trên bản 2.22.7.

### 11.10 Không có trong Store API v2 (chưa cần)
Huỷ đơn và đổi trả phía khách: Store API v2 không có endpoint và UI cũng chưa có nút. Hiện xử lý qua Admin; nếu sau này cần
thì thêm route tuỳ biến gọi workflow huỷ/đổi trả của Medusa.

---

## 12. Dữ liệu seed NẾP

Chạy một lần (idempotent: chạy lại không tạo trùng, mọi bước tra cứu theo tên/handle/mã/SKU trước khi tạo):
```
cd apps/backend && npx medusa exec ./src/scripts/seed-nep-store.ts
```
Seed tự nạp sản phẩm vào chỉ mục tìm kiếm (`/store/search`) ở bước cuối (không cần restart). Lý do: sự kiện `product.created` được xử lý bất đồng bộ nên tiến trình `medusa exec` có thể thoát trước khi nạp xong; lần đầu chạy seed trên DB dev chỉ có 1 trong 8 sản phẩm vào chỉ mục.

| Hạng mục | Giá trị |
|---|---|
| Region | `Việt Nam`, tiền tệ `vnd`, quốc gia `vn`, payment provider `pp_system_default` (COD / thủ công). Tax region `vn` **không có thuế suất** (giá tính đúng như niêm yết). `metadata` chính sách: phí ship 30.000, vận chuyển 2–5 ngày; **các giá trị còn lại là mặc định của starter** (đổi trả 30 ngày...), cần bạn xác nhận. |
| Danh mục (`handle`) | `ao-thun`, `hoodie`, `ao-khoac`, `quan`, `phu-kien` |
| Bộ sưu tập (`handle`) | `dem-sai-gon`, `hem-xom-ngo`, `he-via-he` |
| Sản phẩm (8) | `tee-cho-dem`, `hoodie-via-he`, `bomber-ca-dem`, `non-snapback-nep`, `cargo-hem`, `ao-gio-het-ca`, `tui-deo-cheo-dem-khuya`, `tee-tang-hai` (slug lấy từ `src/data/*` của UI). Tag `new-arrival`: tee-cho-dem, bomber-ca-dem, cargo-hem. |
| Option | `Color` (mọi sản phẩm) và `Size` S/M/L/XL (trừ nón và túi, để kiểm tra nhánh "Một cỡ"). `metadata.color_hexes` đủ cho từng màu. |
| Tồn kho | 30 mỗi variant, **riêng Bomber Ca Đêm size L = 0** để thử trạng thái hết hàng. Kho `Kho NẾP Sài Gòn` gắn Default Sales Channel. |
| Vận chuyển | `Giao tiêu chuẩn` 30.000₫ toàn quốc, **miễn phí khi tạm tính ≥ 999.000₫**; `Giao nhanh trong ngày` 55.000₫ chỉ cho TP. Hồ Chí Minh. `type.description` là mô tả hiển thị ("2 – 5 ngày làm việc", "Nội thành TP. Hồ Chí Minh · nhận trước 21:00"). |
| Mã giảm giá | `NEP10`: giảm 10% tiền hàng, giới hạn một lần cho mỗi customer (giỏ phải có email hoặc khách đã đăng nhập, xem bên dưới); `CHAO50`: giảm 50.000₫ cho đơn hàng. Cả hai viết HOA. |

Đã kiểm chứng bằng `integration-tests/http/nep-store.spec.ts` (giỏ hàng thật qua Store API): giá VND, tồn kho, Express chỉ xuất
hiện khi địa chỉ là TP. Hồ Chí Minh, free ship ≥ 999.000₫, NEP10 và CHAO50 giảm đúng số tiền, mã lạ bị từ chối (`400`),
đặt hàng COD hoàn tất, và email đặt lại mật khẩu có link đúng.

### Lưu ý quan trọng khi nối UI
- **Express chỉ hiện khi `shipping_address.province` VÀ `shipping_address.city` đều đúng chuỗi `"TP. Hồ Chí Minh"`.**
  Medusa coi `province` của địa chỉ là mã tỉnh và so khớp nguyên văn với geo zone; tên tỉnh viết khác (ví dụ "TP.HCM", "Hồ Chí
  Minh") sẽ chỉ nhận được giao tiêu chuẩn. Muốn bền hơn thì thống nhất dùng mã chuẩn (ví dụ `VN-SG`) cho cả UI lẫn geo zone.
- Tỉnh/thành khác vẫn đặt được hàng với giao tiêu chuẩn vì geo zone `Toàn quốc` phủ cả nước (`country_code: "vn"`).
- `NEP10` giới hạn một lần theo `customer_id` của giỏ. Đã kiểm chứng trên backend dev:
  - Giỏ **không có email** (khách chưa đăng nhập, chưa nhập email) → `400 "Attribute value for customer_id is required by promotion campaign budget"`.
  - Giỏ **đã có email** (`POST /store/carts/{id}` với `{ "email": ... }`) → áp được (2 áo 395.000₫ giảm 79.000₫); Medusa gắn khách vãng lai theo email đó.
  - Vì vậy UI muốn cho khách vãng lai dùng NEP10 thì phải cập nhật email của giỏ **trước** khi gọi `.../promotions`.
  - Giới hạn tính theo email nên địa chỉ `+alias` vẫn lách được. Việc chặn lần dùng thứ hai trên cùng một customer **chưa được kiểm chứng**.
  - `CHAO50` không có giới hạn này, áp được cả khi giỏ chưa có email.
- Nội dung sản phẩm (tên phụ, mô tả, chất liệu, giá, đánh giá, tồn kho) là **dữ liệu mẫu** để UI có gì hiển thị: sửa trong Admin.
  Sản phẩm **chưa có ảnh**; UI dùng ảnh placeholder cho tới khi bạn tải ảnh lên.

---

## 13. Thanh toán: hiện trạng và việc còn lại

### Đang chạy được: COD và chuyển khoản
Cả hai dùng chung provider có sẵn `pp_system_default` (không gọi cổng thanh toán nào). UI phân biệt hai cách bằng
`cart.metadata.payment_method` (`"cod"` | `"bank"`); Medusa chép metadata này sang đơn hàng. Đã kiểm chứng bằng test tích hợp:
- `GET /store/payment-providers?region_id=<vnd>` trả `pp_system_default`.
- Luồng khách: cập nhật giỏ (có `metadata.payment_method`) → `payment-collections` → `payment-sessions` (`pp_system_default`) → `complete`.
- Sau khi đặt, đơn **chưa được tính là đã thu tiền** (`payment_status` khác `captured`) và có đúng 1 payment.
- **Chủ shop xác nhận đã nhận tiền** bằng cách capture payment của đơn trong Admin (API: `POST /admin/payments/{id}/capture`):
  `payment_status` chuyển thành `captured`. Với chuyển khoản, đây là bước đối chiếu sao kê; với COD là khi shipper nộp tiền.
- Hoàn tiền: `POST /admin/payments/{id}/refund` với `amount`; hoàn một phần cho `partially_refunded`, hoàn đủ số đã thu cho `refunded`.
- Admin xem cách thanh toán khách chọn trong **metadata của đơn** (`payment_method`); Admin mặc định không hiển thị trường này nổi bật,
  cả hai đơn đều ghi provider là "system default".

### Thông tin tài khoản nhận chuyển khoản
UI hiện **ghi cứng** ngân hàng, số tài khoản, chủ tài khoản trong `src/pages/OrderSuccessPage.jsx` (trông là giá trị mẫu). Số tài khoản
thật là dữ liệu của chủ shop nên backend **không tự đặt giá trị**. Đề xuất theo quy ước của project (chính sách lưu trong `metadata` của region):
chủ shop vào **Admin → Settings → Regions → Việt Nam → Metadata** và thêm 4 khoá sau, UI đọc từ region (đã được tải sẵn ở `/store/regions`):

| Khoá | Ví dụ |
|---|---|
| `bank_transfer_bank_name` | tên ngân hàng |
| `bank_transfer_branch` | chi nhánh |
| `bank_transfer_account_number` | số tài khoản |
| `bank_transfer_account_name` | chủ tài khoản |

Không thể gieo sẵn các khoá rỗng bằng seed: Medusa coi giá trị chuỗi rỗng trong metadata là "xoá khoá". Vì vậy UI nên hiện khối
"Thông tin chuyển khoản" chỉ khi đủ các khoá, và nội dung chuyển khoản dùng mã đơn như hiện nay.

### Chưa làm: MoMo và thẻ Visa/Mastercard
Hai cách này không có trong UI hiện tại (UI chỉ liệt kê cách nào backend có provider). Để làm cần các quyết định và dữ liệu mà backend không tự có:
- Chọn cổng thanh toán (MoMo, VNPay, ZaloPay, PayOS... hoặc Stripe/Adyen, vốn đã có sẵn gói trong `node_modules`) và **tài khoản merchant + khoá bí mật** (đặt vào `.env`, không commit).
- Viết Payment Provider tuỳ biến trong `src/modules/` (tạo giao dịch, nhận kết quả qua webhook `POST /hooks/payment/<provider>`, xác minh chữ ký), kèm trang thanh toán/redirect phía UI.
- Cần URL công khai cho webhook (khi thử ở máy dev phải dùng tunnel).
Đây là phần cần cân nhắc riêng vì liên quan tiền thật và dependency mới.
