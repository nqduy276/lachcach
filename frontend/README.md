# Frontend

Hai trang Vite, JavaScript thuần chia mô-đun (không React hay Vue): cửa hàng `index.html` và trang biểu diễn `cach-hoat-dong.html`. Chỉ import `shared/` và chính nó; nói chuyện với máy chủ qua `src/shop/state/api.js`. Không có máy chủ thì cửa hàng vẫn chạy ở chế độ trình duyệt (dữ liệu trong `localStorage`).

```
index.html, cach-hoat-dong.html   hai điểm vào của Vite
vite.config.js                    dựng ra ../dist; trong lúc dev chuyển /api, /share, /uploads... sang cổng 8787
public/                           logo, favicon, ảnh sản phẩm, tiêu đề bảo mật (_headers)
src/
  shop/
    main.js     định tuyến theo hash (#/san-pham/..), nạp trang theo nhu cầu
    pages/      trang: chủ, cửa hàng, sản phẩm, giỏ, thanh toán, đơn, tài khoản, chính sách, liên hệ, quản trị, bộ nhận diện
    state/      dữ liệu và gọi máy chủ: api, store, catalog-store, account, storefront, backstage-state
    logic/      hàm thuần của giao diện: live-pricing, live-status, payment, orderTools, format, friendly
    ui/         thành phần: components, layout, icons, charts, backdrop, motion, chat, social, photos, product-media, reviews, taste-ui
    art/        hình bao bì minh họa (art.js) và con dấu ngày rang (stamp.js)
    styles/     CSS theo khu vực, cùng một bộ biến thiết kế (tokens.css)
  explainer/    trang Cách hoạt động (đọc ../docs/)
  common/       dùng chung hai trang: dựng DOM, cửa sổ xác thực, logo (brand.js), hoa văn guilloche
  data/         dữ liệu chỉ của giao diện (chính sách, danh mục sơ đồ)
  assets/       phông Lách Tách Display, ảnh
```

```bash
npm run dev:web   # chỉ giao diện, http://localhost:5173
npm run build     # dựng ra dist/
```
