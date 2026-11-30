# Backend

Máy chủ Node của cửa hàng. Chỉ dùng mô-đun có sẵn (`node:http`, `node:sqlite`, `node:crypto`), không thêm thư viện. Nhận yêu cầu HTTP, kiểm tra dữ liệu, áp dụng quy tắc nghiệp vụ rồi gọi kho truy vấn của `database/`.

```
server.js      điểm vào: đọc .env, mở cơ sở dữ liệu, chạy việc nền, mở cổng        (npm run api)
app.js         createApp(): lắp bộ định tuyến, giới hạn tần suất, xác thực quản trị, phục vụ dist/
config.js      chế độ cửa hàng (demo|live) và các giá trị từ biến môi trường
http/          tầng HTTP: core.js (lỗi, tiêu đề bảo mật, giới hạn tần suất, đọc JSON), router.js, static.js,
               validate.js (kiểm tra dữ liệu vào), product-input.js, routes/ (mỗi nhóm tuyến một tệp)
services/      nghiệp vụ, không biết gì về HTTP: accounts, orders, reviews, settings, uploads, audit, notify,
               pricing, recommend, chatbot, gemini, analytics, social, seo, taste-text
jobs/          việc chạy nền: retention.js (dọn dữ liệu, hủy đơn chuyển khoản quá hạn, sao lưu hằng ngày)
```

Quy tắc: `routes/` chỉ nhận yêu cầu và trả kết quả; quy tắc nghiệp vụ nằm ở `services/`; mọi câu SQL nằm ở `database/`. `createApp` không tự mở cổng nên chạy được bằng `node:http`, bằng Vercel Function (`api/index.js`) hoặc ngay trong kiểm thử.

## Biến môi trường

Đặt trong `.env` ở thư mục gốc của dự án (không đưa vào git); mẫu ở `.env.example`.

| Biến                                   | Mặc định                    | Ý nghĩa                                                                                                                                       |
| -------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                                 | `8787`                      | cổng                                                                                                                                          |
| `HOST`                                 | (mọi địa chỉ)               | địa chỉ nghe; `127.0.0.1` khi chỉ cho đường hầm trên cùng máy gọi vào                                                                         |
| `TRUST_PROXY`                          | (trống)                     | `1` khi đứng sau proxy hoặc đường hầm, để giới hạn tần suất theo địa chỉ khách thật                                                           |
| `LOG_REQUESTS`                         | (trống)                     | `1`: in một dòng cho mỗi yêu cầu (giờ, phương thức, đường dẫn, mã trả về); `npm run dev` và `npm run host` tự bật                             |
| `DB_PATH`                              | `database/data/lachtach.db` | tệp cơ sở dữ liệu; bản sao lưu nằm cạnh, trong thư mục `sao-luu/`                                                                             |
| `STORE_MODE`                           | `demo`                      | `demo`: thanh toán mô phỏng (đồ án). `live`: bán thật, chỉ có thanh toán khi nhận hàng và chuyển khoản; bắt buộc `ADMIN_PASSWORD` từ 12 ký tự |
| `ADMIN_PASSWORD`                       | `lachtach-demo`             | mật khẩu quản trị; **đổi khi đưa lên mạng** (máy chủ cảnh báo nếu dùng mặc định)                                                              |
| `PUBLIC_URL`                           | lấy từ tiêu đề `Host`       | địa chỉ công khai dùng trong trang chia sẻ, sơ đồ trang và danh mục                                                                           |
| `ORDER_EXPIRE_HOURS`                   | `24`                        | chế độ live: đơn chuyển khoản chưa thấy tiền sau số giờ này sẽ tự hủy và hoàn tồn kho (1 đến 720)                                             |
| `ORDER_WEBHOOK_URL`                    | (trống)                     | địa chỉ nhận thông báo đơn mới, đơn hủy, tin liên hệ (Slack, Discord, Zapier)                                                                 |
| `BACKUP_KEEP`                          | `14`                        | số bản sao lưu hằng ngày giữ lại                                                                                                              |
| `GEMINI_API_KEY`                       | (trống)                     | khóa Gemini lấy ở https://aistudio.google.com/apikey ; trống thì tắt AI, trợ lý và gợi ý dùng luật                                            |
| `GEMINI_MODEL`                         | `gemini-3.5-flash-lite`     | mô hình                                                                                                                                       |
| `GEMINI_DAILY_LIMIT`                   | `300`                       | số lượt gọi AI tối đa mỗi ngày cho cả cửa hàng (mỗi địa chỉ tối đa 60)                                                                        |
| `GEMINI_TIMEOUT_MS`, `GEMINI_ENDPOINT` | `6000`, địa chỉ Google      | tùy chọn                                                                                                                                      |
| `CHAT_RETENTION_DAYS`                  | `30`                        | số ngày giữ lịch sử trò chuyện của khách đã đăng nhập (1 đến 365)                                                                             |
| `CHAT_KEEP_MESSAGES`                   | `50`                        | số tin tối đa mỗi người (2 đến 500)                                                                                                           |
| `API_PORT`                             | `8787`                      | chỉ cho `npm run dev`: cổng của máy chủ API (không dùng `PORT` vì nhiều công cụ đặt `PORT` cho trang web)                                     |

## Gemini: gửi gì đi và không gửi gì

- Gửi: câu hỏi của khách (đã **che** email, số điện thoại, mã đơn, mã giới thiệu), tối đa 6 tin nhắn gần nhất, danh mục sản phẩm và các chính sách công khai của cửa hàng.
- Không gửi: email, địa chỉ, số điện thoại, nội dung đơn hàng, mật khẩu, mã đăng nhập, số thẻ. Tra đơn và chuyển người thật không đi qua AI.
- Tin nhắn của khách nằm trong thẻ `<khach>` và được dặn là dữ liệu, không phải lệnh. Câu trả lời của mô hình được kiểm tra lại: bỏ đường dẫn, bỏ mã sản phẩm không có trong cơ sở dữ liệu, giá luôn lấy từ cơ sở dữ liệu.
- Khóa chỉ nằm trong tiêu đề `x-goog-api-key` của yêu cầu gửi tới Google; không vào log, phản hồi hay thông báo lỗi.
- Gói miễn phí của Google có thể dùng nội dung gửi lên để cải thiện sản phẩm của họ; khung chat chỉ ghi ngắn "Không nhập thông tin cá nhân".
- Kiểm tra khóa: `npm run ai:check`.

## Lịch sử trò chuyện và dọn dữ liệu

- **Khách chưa đăng nhập: không lưu.** Chỉ có số đếm ẩn danh (`chat_stats`: ngày, ý định, nguồn trả lời), không nội dung, không địa chỉ.
- **Khách đã đăng nhập: lưu theo tài khoản**, đọc lại ở mọi máy, giữ tối đa `CHAT_RETENTION_DAYS` ngày và `CHAT_KEEP_MESSAGES` tin; email và số điện thoại bị che trước khi lưu; khách tự xóa được, xóa tài khoản thì xóa luôn lịch sử.
- **Dọn dữ liệu** (`jobs/retention.js`) chạy nền mỗi giờ, không nằm trên đường xử lý yêu cầu: xóa theo lô 500 dòng theo chỉ mục, nên không khóa ghi lâu (một lượt "không có gì để xóa" mất khoảng 0,007 ms). Cùng lượt đó xóa phiên đăng nhập hết hạn, số đếm quá 400 ngày, nhật ký quản trị quá 365 ngày, hủy đơn chuyển khoản quá hạn (chế độ live) và tạo bản sao lưu của ngày.
