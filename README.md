# Lách Tách

Cửa hàng cà phê rang xay và trà sao tay (đồ án CO3027, Thương mại điện tử). Viết bằng Node.js và JavaScript thuần, không dùng framework.

## Chạy

Cần Node.js 24. Trong thư mục này:

```bash
npm ci
npm run dev
```

Mở http://localhost:5173. Khu quản trị ở http://localhost:5173/#/quan-tri, mật khẩu mặc định `lachtach-demo`.

Chatbot dùng Gemini nếu có khóa: chép `.env.example` thành `.env` rồi điền `GEMINI_API_KEY`. Không có khóa thì chatbot vẫn trả lời bằng luật.

Nếu `npm ci` báo lỗi khi tải Chrome (chỉ dùng cho kiểm thử trình duyệt `npm run e2e`), chạy `npm ci --ignore-scripts`.

Lệnh khác:

| Lệnh            | Việc làm                                         |
| --------------- | ------------------------------------------------ |
| `npm start`     | dựng bản chạy thật, mở tại http://localhost:8787 |
| `npm test`      | chạy bộ kiểm thử                                 |
| `npm run build` | dựng giao diện vào `dist/`                       |

## Cho trang trên Vercel dùng máy chủ ở một máy

Trang trên Vercel chỉ phục vụ giao diện; tài khoản, đơn hàng, quản trị chạy ở máy đang mở `npm run host` (dữ liệu lưu trên máy đó). Máy đó cần [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) (macOS `brew install cloudflared`, Windows `winget install --id Cloudflare.cloudflared`) và tệp `.env` có `ADMIN_PASSWORD` dài từ 12 ký tự (đây là mật khẩu quản trị trên trang).

1. Máy chạy máy chủ, cửa sổ thứ nhất: `npm run host`
2. Cùng máy, cửa sổ thứ hai: `npm run host:public -- --tunnel-only`, rồi gửi địa chỉ `https://....trycloudflare.com` nó in ra cho người giữ dự án Vercel.
3. Người giữ dự án Vercel (đã `vercel login` và `vercel link`): `npm run host:public -- --backend <địa chỉ đó>`

Nếu máy chạy máy chủ cũng là máy giữ dự án Vercel thì bước 2 và 3 gộp thành `npm run host:public`. Giữ hai cửa sổ mở và máy không ngủ; đóng đường hầm rồi mở lại thì địa chỉ đổi, phải làm lại bước 3.

## Cấu trúc thư mục

```
frontend/   giao diện (Vite): src/shop là cửa hàng, src/explainer là trang giải thích thanh toán
backend/    máy chủ Node: http (tuyến), services (nghiệp vụ, chatbot, gợi ý), jobs
database/   SQLite: schema, repositories, seeds, sao lưu
shared/     mã dùng chung hai phía: commerce, data (catalog), domain, flows, engine
api/        cổng vào cho Vercel và tài liệu các tuyến API
tests/      kiểm thử tự động (npm test) và kiểm thử trình duyệt e2e
scripts/    công cụ phụ trợ: chạy dev, đưa lên mạng, kiểm tra Gemini, dựng sơ đồ
docs/       sơ đồ và tài liệu thiết kế
```

Chiều phụ thuộc: `frontend → shared`, `api → backend → database → shared`.

Các thư mục `api`, `backend`, `database`, `frontend`, `shared` đều có `README.md` riêng.
