# API Lách Tách

Giao diện HTTP của cửa hàng. Mã xử lý nằm ở `backend/http/routes/`; thư mục này giữ **cổng vào** cho Vercel (`index.js`) và **tài liệu hợp đồng** dưới đây. `tests/api-docs.test.js` kiểm tra mọi tuyến đã đăng ký đều có mặt ở đây, nên tài liệu không lệch khỏi mã.

- Gốc: `http://localhost:8787` (`npm run api`). Mọi phản hồi là JSON, trừ trang HTML (`/share`, `/san-pham`), CSV, XML, ảnh và tệp sao lưu.
- Lỗi: `{ "error": { "code": "...", "message": "..." } }` kèm mã HTTP tương ứng. Tiền là VND, số nguyên.
- Giới hạn: thân yêu cầu tối đa 64 KB (ảnh tải lên 5 MB); 600 yêu cầu mỗi phút mỗi địa chỉ; mỗi nhóm tuyến có hạn mức riêng (quá thì `429`).
- Khách đăng nhập gửi `Authorization: Bearer <mã>` lấy từ `POST /api/auth/login`; quản trị gửi mã lấy từ `POST /api/admin/login`.
- Hai chế độ cửa hàng (`STORE_MODE`): `demo` (mặc định, thanh toán mô phỏng) và `live` (bán thật: thanh toán khi nhận hàng và chuyển khoản). Khác biệt được ghi ở từng tuyến.

## Hệ thống

| Tuyến | Việc |
| --- | --- |
| `GET /api/health` | dò máy chủ: `{ ok, database, products, accounts, ai: { enabled, model }, chat: { retentionDays }, mode }`. Không bao giờ trả khóa |
| `GET /api/store` | thông tin công khai của cửa hàng: `{ mode, persistent, profile, payments, bank, orderExpireHours, ready, issues }`. Giao diện dùng để hiện chân trang, cách thanh toán và chặn đặt hàng khi cửa hàng chưa cấu hình xong |

## Danh mục và gợi ý

| Tuyến | Việc |
| --- | --- |
| `GET /api/products`, `GET /api/products/:id` | sản phẩm đang bán, không có giá vốn; có `rating` (`avg`, `count`) và `sold` khi đã có dữ liệu thật |
| `POST /api/events` | đếm hành vi ẩn danh `{ name: view\|cart\|checkout\|paid\|failed\|quiz, count? }` (count tối đa 20) |
| `POST /api/recommend/taste` | gợi ý theo gu: `{ prefs: {kind?, body?, edge?, sweet?, aroma?, brew?, maxPriceVnd?} }` hoặc `{ text }` (kể bằng lời, được Gemini đọc hiểu hoặc luật từ khóa nếu không có AI) |
| `GET /api/recommend/also-bought/:id` | món khách thường mua kèm; `source: orders` khi đủ 5 đơn, ngược lại `rule` |
| `GET /api/products/:id/reviews` | đánh giá: `{ summary: { avg, count, distribution }, reviews, canReview, loggedIn, mine }` |
| `POST /api/products/:id/reviews` | viết hoặc sửa đánh giá `{ rating: 1..5, title?, body (từ 10 ký tự) }`. Cần đăng nhập và **đã mua sản phẩm** (`403 not_purchased` nếu chưa); mỗi khách một đánh giá cho mỗi sản phẩm |

## Đặt hàng

| Tuyến | Việc |
| --- | --- |
| `POST /api/quote` | báo giá giỏ hàng `{ lines: [{id, variant?, qty}], shipping?, promo?, ref?, method? }` → tiền, ưu đãi kèm lý do, `issues` (thiếu hàng). Ưu đãi cá nhân chỉ có khi đã đăng nhập. `method: "cod"` ở chế độ live cộng phí thu hộ |
| `POST /api/orders` | tạo đơn `{ orderId, lines, shipping?, promo?, ref?, customer: {email, fullName, phone, address, city}, payment: {method, state?, last4?} }`. Máy chủ tự tính tiền; `409` nếu hết hàng; gửi lại cùng `orderId` thì không tạo đơn thứ hai (chỉ chủ đơn nhận lại nội dung). Chế độ live: `method` là `cod` hoặc `bank`, trạng thái do máy chủ đặt; `503 not_persistent` nếu máy chủ không có nơi lưu bền, `503 not_ready` khi cửa hàng chưa điền tên pháp lý, địa chỉ, điện thoại, email |
| `GET /api/orders/:id?email=` | tra đơn: chỉ chủ đơn (đang đăng nhập đúng tài khoản, hoặc khách vãng lai đúng email của đơn). Không trả ghi chú nội bộ |
| `POST /api/orders/:id/cancel` | khách tự hủy đơn khi còn ở bước đóng gói (chỉ đơn live) `{ email?, reason? }`; hoàn tồn kho |

## Trợ lý

| Tuyến | Việc |
| --- | --- |
| `POST /api/chat` | `{ message, context? }` → `{ intent, reply, cards, suggestions, handoff?, source: gemini\|rules, saved }`. Tra đơn, chuyển người thật và lời chào không đi qua mô hình |
| `GET /api/chat/history` | lịch sử của chính tài khoản `{ messages, saved, retentionDays }`; khách chưa đăng nhập nhận danh sách rỗng |
| `DELETE /api/chat/history` | khách tự xóa lịch sử của mình (cần đăng nhập) |

## Tài khoản khách

| Tuyến | Việc |
| --- | --- |
| `POST /api/auth/register` | `{ email, password, fullName, claimOrderId? }` → `{ token, account }`. Mật khẩu 8 đến 128 ký tự, băm bằng scrypt |
| `POST /api/auth/login` | `{ email, password }` → `{ token, account }`; email lạ và mật khẩu sai cùng một thông báo; quá 10 lần mỗi 15 phút cho một email thì `429` |
| `POST /api/auth/email-status` | `{ email }` → `{ hasAccount }`: để bước thanh toán mời đăng nhập |
| `POST /api/auth/logout` | thu hồi mã đăng nhập |
| `GET /api/auth/me`, `PATCH /api/auth/me` | hồ sơ, hạng thành viên, mã giới thiệu, số đơn đã thanh toán |
| `GET /api/auth/orders` | đơn của chính tài khoản, mới nhất trước, kèm vận đơn (`shipment`) và lý do hủy (`cancel`) |

Mã đăng nhập là 32 byte ngẫu nhiên, hết hạn sau 30 ngày; cơ sở dữ liệu chỉ lưu SHA-256 của mã.

## Mạng xã hội và tìm kiếm

| Tuyến | Việc |
| --- | --- |
| `POST /api/share` | ghi lượt chia sẻ `{ productId, channel: facebook\|zalo\|tiktok\|copy\|native, ref? }` |
| `GET /share/:id?ref=` | trang xem trước cho Facebook, Zalo (thẻ Open Graph), chuyển người thật về trang sản phẩm |
| `GET /san-pham/:id` | trang sản phẩm đầy đủ chữ và dữ liệu có cấu trúc (JSON-LD Product, Offer, AggregateRating) cho công cụ tìm kiếm |
| `GET /sitemap.xml`, `GET /robots.txt` | sơ đồ trang và chỉ dẫn cho trình thu thập (chặn `/api/`) |
| `GET /api/feeds/products.json`, `GET /api/feeds/facebook.csv` | danh mục cho TikTok Shop, Facebook Shop |
| `GET /uploads/:id` | ảnh sản phẩm do chủ cửa hàng tải lên (bất biến, lưu đệm lâu) |
| `POST /api/contact` | tin nhắn liên hệ `{ name, email, phone?, message, website }`; `website` là ô bẫy cho máy, phải để trống; 5 tin mỗi phút |

## Quản trị (cần mã quản trị)

| Tuyến | Việc |
| --- | --- |
| `POST /api/admin/login` `{ password }`, `POST /api/admin/logout` | mã phiên hết hạn sau 8 giờ; tối đa 8 lần đăng nhập mỗi phút |
| `GET /api/admin/data` | đơn, số đếm hành vi, khách hàng, lượt chia sẻ cho dashboard |
| `GET /api/admin/analytics?days=30` | số liệu tổng hợp tính ở máy chủ |
| `GET /api/admin/orders`, `GET /api/admin/customers`, `GET /api/admin/products` | danh sách đầy đủ (sản phẩm có giá vốn) |
| `PATCH /api/admin/orders/:id` | `{ action }`. Chế độ demo: `capture\|ship\|settle`. Chế độ live: `capture` (xác nhận đã nhận tiền), `ship` (`{ carrier, tracking }`, đơn chuyển khoản phải nhận tiền trước), `deliver` (COD: thu và tất toán), `cancel` (`{ reason }`, chỉ khi còn đóng gói, hoàn tồn kho; đã trả tiền thì đánh dấu cần hoàn tiền), `note` (`{ note }`, ghi chú nội bộ). `409` nếu sai trạng thái |
| `POST /api/admin/products`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id` | quản lý sản phẩm (chỉ nhận các trường cho phép; `photos` chỉ nhận ảnh đã tải lên hoặc ảnh đóng gói sẵn) |
| `POST /api/admin/demo`, `DELETE /api/admin/demo` | nạp hoặc xóa dữ liệu mẫu (cờ `sample`) |
| `GET /api/admin/settings`, `PUT /api/admin/settings` | hồ sơ pháp lý và liên hệ, ngân hàng nhận tiền, phí thu hộ, bật tắt cách thanh toán; trả kèm danh sách ngân hàng và các việc còn thiếu (`issues`) |
| `GET /api/admin/messages`, `PATCH /api/admin/messages/:id` | tin nhắn liên hệ; đánh dấu đã xử lý `{ handled }` |
| `GET /api/admin/reviews`, `DELETE /api/admin/reviews/:id` | kiểm duyệt đánh giá |
| `POST /api/admin/uploads` | tải ảnh sản phẩm `{ dataUrl }` (JPEG, PNG, WebP, tối đa 3 MB, kiểm cả dấu đầu tệp) → `{ id, url }` |
| `GET /api/admin/audit` | 100 thao tác quản trị gần nhất |
| `GET /api/admin/backup` | tải một bản sao cơ sở dữ liệu |

## Webhook báo đơn mới

Đặt `ORDER_WEBHOOK_URL` thì máy chủ gửi `POST` JSON `{ event, text, content, at, data }` khi có `order.created`, `order.cancelled`, `contact.new`. Khuôn dạng khớp Slack, Discord và Zapier. Biến môi trường và chính sách dữ liệu: `backend/README.md`.
