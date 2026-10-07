# Lách Tách: cửa hàng cà phê và trà Việt, kèm trang "Sau nút Thanh toán"

Đồ án môn **Thương mại điện tử** (CO3027), mô hình **B2C**. Lách Tách bán cà phê rang xay và trà sao tay theo mẻ nhỏ, kèm dụng cụ pha và hộp quà; mỗi gói in ngày rang hoặc ngày sao. Dự án gồm **hai trang** và một **máy chủ API nhỏ** (Node + SQLite) cho các tính năng cần dữ liệu thật:

| Trang | File | Dùng để |
| --- | --- | --- |
| **Cửa hàng Lách Tách** | `index.html` | Website bán hàng hoàn chỉnh: duyệt sản phẩm, chọn gu, giỏ hàng, thanh toán chạy qua engine, đơn hàng; kèm khu quản trị (sản phẩm, đơn hàng, dashboard) |
| **Cách hoạt động** | `cach-hoat-dong.html` | Trang biểu diễn cơ chế đằng sau nút "Thanh toán": sơ đồ tuần tự vẽ trực tiếp, giải thích, so sánh phí, thư viện sơ đồ. Đây là trang để **thuyết trình** phần thanh toán điện tử |

Cửa hàng trông như một web bán hàng bình thường và **không hiện chi tiết kỹ thuật cho khách**. Phần chạy phía sau (kịch bản thẻ thử, nhật ký từng thông điệp, điều khiển đơn) nằm ở **Hậu trường**, chỉ mở khi người trình bày gọi.

> Mọi giao dịch đều là **mô phỏng**: không có tiền thật, không kết nối ngân hàng hay mạng thẻ. Khi chạy cùng máy chủ, thông tin khách và đơn hàng được lưu vào cơ sở dữ liệu SQLite trên máy bạn (không có số thẻ, chỉ 4 số cuối); không có máy chủ thì cửa hàng chạy trong trình duyệt như một trang tĩnh. Tỷ lệ phí và tỷ giá là số minh họa (riêng phí PayPal Việt Nam 4,40% + 0,30 USD lấy từ [trang biểu phí của PayPal](https://www.paypal.com/vn/webapps/mpp/merchant-fees), cập nhật 28/05/2026). Thông tin vùng trồng và nhà cung cấp là nội dung minh họa.

## Chạy thử

Cần Node.js 24 trở lên (máy chủ dùng `node:sqlite` có sẵn trong Node, không cần cài cơ sở dữ liệu riêng).

```bash
npm ci
npm run dev         # chạy hết: máy chủ API (cổng 8787) rồi giao diện http://localhost:5173
```

`npm run dev` mở máy chủ trước, giao diện sau, nên trợ lý, tài khoản và ưu đãi hiện ngay từ lần mở đầu. Không có máy chủ thì các tính năng đó tự ẩn (cửa hàng vẫn chạy); muốn chỉ chạy giao diện: `npm run dev:web`. Một cổng duy nhất, giống bản triển khai thật: `npm run start` (dựng `dist/` rồi để máy chủ phục vụ cả trang lẫn API ở http://localhost:8787). Mở Hậu trường (Alt + Shift + H) hoặc `#/quan-tri`; mật khẩu quản trị mặc định `lachtach-demo`, nút "Nạp dữ liệu mẫu" tạo 90 ngày đơn hàng để dashboard có số liệu.

**Bật Gemini cho trợ lý và gợi ý bằng lời (tùy chọn):** lấy khóa miễn phí ở https://aistudio.google.com/apikey, sao chép `.env.example` thành `.env`, điền `GEMINI_API_KEY=...`, chạy `npm run ai:check` để thử khóa, rồi `npm run dev`. Máy chủ in "Trợ lý AI: bật" khi nhận được khóa. Không có khóa thì trợ lý trả lời bằng luật như cũ. Tệp `.env` không được đưa vào git; đừng dán khóa vào mã nguồn hay trò chuyện.

| Lệnh | Việc làm |
| --- | --- |
| `npm run dev` | **Chạy hết**: máy chủ API rồi giao diện (proxy `/api` và `/share` sang cổng 8787), log gom một cửa sổ; Ctrl + C tắt cả hai. Đổi cổng API bằng `API_PORT` |
| `npm run dev:web` | Chỉ chạy giao diện (không máy chủ) |
| `npm run api` | Chỉ chạy máy chủ API và cơ sở dữ liệu (`server/`) |
| `npm run ai:check` | Thử khóa Gemini: gửi một câu chào và báo kết quả hoặc lỗi |
| `npm run build` | Dựng bản tĩnh vào `dist/` gồm cả hai trang |
| `npm run start` | `build` rồi phục vụ `dist/` và API trên cùng một cổng |
| `npm run preview` | Xem bản dựng tĩnh (không có API) |
| `npm test` | Chạy 82 bài kiểm thử: thanh toán, các luồng, giỏ hàng, kho sản phẩm, gợi ý, phân tích, mô hình tài chính, logo, bộ biểu tượng, phông chữ, máy chủ (giá, tài khoản khách, gợi ý, chatbot, đơn hàng, quản trị, giới hạn), Gemini (máy chủ giả, không gọi mạng) |
| `npm run e2e` | Kiểm thử trình duyệt thật (Puppeteer): mở cửa hàng cùng máy chủ, chat, tạo tài khoản, đặt đơn bằng tài khoản, đăng nhập lại, quản trị |
| `npm run diagrams` | Sinh lại sơ đồ (`.mmd`, `.svg`, `.png`) vào `content/diagrams` và `content/WORKFLOWS.md` |
| `npm run font` | Dựng phông Lách Tách Display (TTF, WOFF) và đường nét chữ của logo từ `scripts/fonts` |
| `npm run brand` | Xuất logo và favicon từ một bản vẽ duy nhất (`src/shared/brand.js`) |
| `npm run screens` | Chụp ảnh giao diện thật vào `../tai-lieu/anh-chup` (cần `npm run build`; tự chạy máy chủ thật với dữ liệu mẫu) |
| `npm run finance` | Tính mô hình tài chính (BEP, dự báo) cho báo cáo |
| `npm run design-facts` | Đo tỷ lệ tương phản WCAG của bảng màu |
| `npm run report` | Dựng báo cáo PDF bằng LaTeX (XeLaTeX qua latexmk) từ `../bao-cao/` |
| `npm run report:hinh` | Xuất cành cà phê, cành trà và logo sang PDF vector cho bìa báo cáo (cần `rsvg-convert`) |
| `npm run slides` | Dựng slide: PDF, PowerPoint sửa được (`.pptx`) và ghi chú trình bày vào `../slides/` |
| `npm run nop-bai` | Gom bài nộp vào `../nop-bai/`: báo cáo PDF, mã LaTeX, mã nguồn, slide, kịch bản video, bảng đối chiếu yêu cầu |

Biến môi trường của máy chủ (đặt trong `web/.env`, mẫu ở `.env.example`): `PORT` (8787), `DB_PATH` (`server/data/lachtach.db`), `ADMIN_PASSWORD` (`lachtach-demo`, **phải đổi** khi đưa lên mạng), `PUBLIC_URL` (địa chỉ công khai cho trang chia sẻ và danh mục), `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-3.5-flash-lite`), `GEMINI_DAILY_LIMIT` (300), `CHAT_RETENTION_DAYS` (30: số ngày giữ lịch sử trò chuyện của khách đã đăng nhập; khách chưa đăng nhập không được lưu), `CHAT_KEEP_MESSAGES` (50). Danh sách đầy đủ ở [`../tai-lieu/API.md`](../tai-lieu/API.md).

Mã giảm giá thử: `LACHTACH10` (giảm 10%, tối đa 100.000 ₫) và `FREESHIP`.

## Cửa hàng có gì

- **Thương hiệu "tem giấy":** tên Lách Tách (tiếng hạt cà phê nứt vỏ khi rang, và chiếc tách); câu chào "Từ tiếng lách tách đầu tiên đến ngụm cuối cùng."; logo là hình giọt chia đôi bằng đường cong chữ S, nửa hạt cà phê, nửa lá trà; **phông chữ riêng Lách Tách Display** do nhóm tự dựng bằng mã (`scripts/fonts`); bảng màu bảy màu của bao bì in; **53 biểu tượng tự vẽ** theo lối in hai màu lệch khớp; 13 hình sản phẩm có nhãn chữ, con dấu ngày rang và bộ phận chuyển động. Khi rê vào một sản phẩm, **nền trang đổi theo món đó**. Trang **Bộ nhận diện** (`#/nhan-dien`, mở từ Hậu trường) gom logo, màu, chữ, biểu tượng và hình sản phẩm.
- **Trang chủ:** hero chia hai vùng "Cà phê" và "Trà" gặp nhau ở đường cong chữ S; cam kết, chọn nhanh theo gu, nhóm hàng, công thức pha, hành trình từ lửa rang tới tách, hộp quà. **Ảnh thật** từ Wikimedia Commons, mỗi ảnh có dòng ghi nguồn bấm được (`src/shop/ui/photos.js`).
- **Cửa hàng và trang sản phẩm:** 13 sản phẩm trong 4 nhóm, lọc, sắp xếp, tìm kiếm có gợi ý; phiếu hạt và phiếu trà, công thức pha, gợi ý mua kèm, ngày giao dự kiến.
- **Chọn gu** (`#/chon-gu`): bài bốn câu, ba kết quả kèm điểm khớp và lý do bằng lời.
- **Giỏ hàng, thanh toán 3 bước, đơn hàng:** giao hàng trong nước Việt Nam, giá VND, bốn phương thức thanh toán (PayPal luôn đi đường quốc tế và tính bằng USD), theo dõi đơn.
- **Tài khoản khách** (`#/tai-khoan`, nút người ở đầu trang): tạo tài khoản và đăng nhập (mật khẩu băm scrypt); trang tài khoản có hạng thành viên và tiến độ lên hạng, mã giới thiệu, thông tin giao hàng điền sẵn và đơn đã đặt (đọc từ máy chủ). **Ưu đãi cá nhân (khách mới, hạng Bạc/Vàng, giới thiệu bạn bè) gắn với tài khoản đăng nhập**; khách chưa đăng nhập vẫn mua được, chỉ không có ưu đãi cá nhân và được mời đăng nhập. Khách từng mua mà chưa có tài khoản nhận lại email bằng mã một đơn đã đặt.
- **Khu quản trị** (`#/quan-tri`): đăng nhập, dashboard (doanh thu, phễu, phí theo phương thức, nhận xét tự động, BEP trực tiếp, khách hàng và hạng thành viên, kênh chia sẻ), quản lý sản phẩm, quản lý đơn (xác nhận giao hàng, quyết toán), nạp và xóa dữ liệu mẫu.
- **Hậu trường** (nút ở chân trang hoặc phím **Alt + Shift + H**): chọn kịch bản thẻ thử, xem nhật ký giao dịch, điều khiển đơn, liên kết tới quản trị và trang Cách hoạt động.

### Sáu tính năng nâng cao (cần máy chủ)

| Tính năng | Nơi cài đặt |
| --- | --- |
| **Gợi ý bằng thuật toán + AI:** chấm điểm theo gu, cộng "khách thường mua kèm" (lọc cộng tác theo món, cần ≥ 5 đơn, dưới đó dùng luật); khách có thể **kể bằng lời** ("trà thơm nhẹ buổi tối, tầm 150 nghìn"), Gemini đọc hiểu thành bộ gu rồi thuật toán xếp hạng (không có khóa thì đọc bằng từ khóa) | `server/services/recommend.js`, `src/shop/logic/recommend.js`, `src/shop/pages/quiz.js` |
| **Chatbot (luật + Gemini):** lớp luật trả lời chắc chắn (tra đơn có xác thực, vận chuyển, thanh toán, pha chế, đổi trả, chuyển người thật); có khóa thì Gemini diễn đạt tự nhiên và trả lời câu hỏi tự do, chỉ dựa trên dữ liệu cửa hàng; tin nhắn được che email, số điện thoại, mã đơn trước khi gửi; lỗi AI thì dùng lại câu theo luật | `server/services/chatbot.js`, `server/services/gemini.js`, `src/shop/ui/chat.js` |
| **Giá cá nhân hóa:** hạng thành viên, ưu đãi khách mới, thưởng giới thiệu, **gắn với tài khoản đăng nhập**; máy chủ tính lại mọi số tiền và có chốt chặn (≤ 12%, ≤ 150.000 ₫, không thấp hơn giá vốn + 10%) | `server/services/pricing.js`, `server/accounts.js`, `src/shop/logic/live-pricing.js` |
| **Ưu tiên điện thoại:** bố cục một cột trên màn hẹp, hero xếp chồng, hàng danh mục cuộn ngang, ngăn kéo giỏ hàng toàn chiều cao, biểu mẫu thanh toán đủ rộng để chạm, hiệu ứng rê chuột chỉ bật với chuột; kiểm tra ở 390 px không có thanh cuộn ngang; khung chat gần kín chiều rộng trên điện thoại | `src/shop/styles/`, `src/shop/styles/server.css` |
| **Thương mại xã hội:** trang chia sẻ có thẻ Open Graph (Facebook, Zalo), link giới thiệu, danh mục CSV và JSON cho TikTok Shop và Facebook | `server/services/social.js`, `src/shop/ui/social.js` |
| **Dashboard phân tích:** số liệu tính ở máy chủ từ cơ sở dữ liệu | `server/services/analytics.js`, `src/shop/logic/analytics.js` |

Danh sách API: [`../tai-lieu/API.md`](../tai-lieu/API.md).

Thẻ thử (có sẵn trong Hậu trường và ô nhập thẻ): `4242 4242 4242 4242` thành công, `4000 0027 6000 3184` hỏi OTP (nhập `123456`), `4000 0000 0000 9995` không đủ số dư, `4100 0000 0000 0019` bị chặn gian lận.

## Trang Cách hoạt động có gì

- **Demo:** chọn khách ở nước nào, chọn phương thức, bấm Thanh toán và xem sơ đồ tuần tự vẽ trực tiếp từng thông điệp. Có chế độ "Từng bước" để vừa bấm vừa thuyết trình.
- **Cơ chế:** bảy chương giải thích Visa/Mastercard, PayPal, ví token hóa, VietQR, thanh toán đa quốc gia và bảo mật.
- **Phí và so sánh:** cùng một đơn hàng, mỗi phương thức để lại cho cửa hàng bao nhiêu; phí hiệu dụng theo giá trị đơn.
- **Sơ đồ:** thư viện mọi sơ đồ, tải được SVG, PNG và mã Mermaid.

## Bố cục dự án

Thư mục `web/` chỉ chứa thứ để **chạy** cửa hàng. Mọi thứ khác nằm ngoài, cạnh nó:

```
Ecom/
  web/         mã nguồn chạy được (thư mục này)
  bao-cao/     báo cáo LaTeX và PDF, tiếng Việt và tiếng Anh (Bao-cao-Lach-Tach.tex, Bao-cao-Lach-Tach-EN.tex, hcmut.sty, chuong/, chuong-en/, du-lieu/, du-lieu-en/, hinh/, anh/)
  slides/      slide: Slides-Lach-Tach.pptx (sửa được), .pdf, ghi chú, và bản -EN tiếng Anh; mã dựng build.mjs, export-*.mjs
  tai-lieu/    ARCHITECTURE.md, API.md, CHECKLIST.md, DEMO-SCRIPT.md, KICH-BAN-VIDEO.md, anh-chup/
  nop-bai/     bài nộp gom lại (npm run nop-bai; không đưa vào git)
```

Bên trong `web/`:

```
index.html                Trang 1: cửa hàng
cach-hoat-dong.html       Trang 2: biểu diễn cách hoạt động
src/
  domain/     Logic thanh toán thuần, có test: máy trạng thái, phí, rủi ro, kiểm tra thẻ, tiền tệ, mã QR
  data/       Dữ liệu: danh mục, vị và cách pha, biểu phí, phương thức, thẻ thử
  flows/      Mỗi phương thức một luồng. build(ctx) trả về danh sách bước
  engine/     Player: phát luồng từng bước, hỏi khách ở các gate
  shared/     Dùng chung: dựng DOM, cửa sổ xác thực, logo (brand.js), con dấu
  shop/       Cửa hàng
    pages/      trang: chủ, cửa hàng, sản phẩm, giỏ, thanh toán, đơn, chọn gu, quản trị, bộ nhận diện
    state/      dữ liệu và gọi máy chủ: store, catalog-store, events, api, backstage-state
    logic/      hàm thuần: pricing, live-pricing, recommend, analytics, payment, orderTools, format
    ui/         thành phần: components, icons, charts, backdrop, motion, backstage, chat, social, photos
    art/        hình vẽ sản phẩm và cành hoa
    styles/     CSS
  explainer/  Trang Cách hoạt động
server/       Máy chủ API: app.js (tuyến), db.js (lược đồ), repo.js (truy vấn), services/ (giá, gợi ý, chatbot, chia sẻ, phân tích)
content/      Nội dung đọc: co-che/ (7 chương), diagrams/ (13 sơ đồ), WORKFLOWS.md
tests/        Kiểm thử đơn vị (node:test) và e2e/ (trình duyệt thật)
scripts/      Công cụ dựng: fonts/, assets/, report/, docs/; paths.mjs giữ vị trí các thư mục
public/       Logo, favicon, tiêu đề bảo mật (_headers), robots.txt
```

Điểm thiết kế chính: **luồng thanh toán là dữ liệu**. Giao diện, kiểm thử, sơ đồ tuần tự và `content/WORKFLOWS.md` đều đọc từ cùng một nơi (`src/flows`) nên không bao giờ lệch nhau. Logic tính giá, gợi ý, phân tích và máy trạng thái thanh toán là hàm thuần dùng chung cho trình duyệt và máy chủ, nên máy chủ tính lại đúng cách trình duyệt tính. Mọi bảng tài chính trong báo cáo do `scripts/report/finance-model.mjs` tính từ catalog và biểu phí, nên báo cáo, slide, dashboard và mã nguồn luôn khớp; liên kết nguồn và bảng "nguồn của từng số liệu" nằm ở `scripts/report/sources.mjs`.

Tài liệu kiến trúc chi tiết: [`../tai-lieu/ARCHITECTURE.md`](../tai-lieu/ARCHITECTURE.md). Kịch bản thuyết trình 7 phút: [`../tai-lieu/DEMO-SCRIPT.md`](../tai-lieu/DEMO-SCRIPT.md). Bảng đối chiếu yêu cầu của giáo viên: [`../tai-lieu/KIEM-TRA-YEU-CAU-GIAO-VIEN.md`](../tai-lieu/KIEM-TRA-YEU-CAU-GIAO-VIEN.md).

## Triển khai và bảo mật

`npm run build` tạo `dist/` gồm các tệp tĩnh (Netlify hoặc Cloudflare Pages: `netlify.toml`, `public/_headers`). Phần máy chủ (`server/`) cần một nơi chạy Node 24 có ổ đĩa bền cho tệp SQLite (một máy ảo nhỏ, hoặc dịch vụ như Fly.io, Railway, Render); `npm run start` phục vụ cả hai trên một cổng, và `netlify.toml` có thể chuyển `/api/*` sang máy chủ ấy. Chưa triển khai công khai.

### Triển khai lên Vercel

Repo có sẵn `vercel.json` và hàm `api/index.js`: Vercel dựng giao diện (`npm run build` ra `dist/`) và chạy máy chủ API (`server/app.js`) thành một Vercel Function, nên nút trợ lý, gợi ý, báo giá và đặt hàng hiện và chạy được. Không có hàm này thì Vercel chỉ phát hành trang tĩnh, `/api/health` không trả lời và giao diện tự ẩn mọi tính năng cần máy chủ (kể cả nút trợ lý).

Đặt trong **Project Settings > Environment Variables** rồi **Redeploy** (biến mới chỉ có hiệu lực ở lần triển khai sau): `GEMINI_API_KEY` (khóa Gemini, trống thì trợ lý trả lời bằng luật), `ADMIN_PASSWORD` (không đặt thì khu quản trị bị khóa), tùy chọn `PUBLIC_URL`, `GEMINI_MODEL`, `GEMINI_DAILY_LIMIT`, `CHAT_RETENTION_DAYS`, `CHAT_KEEP_MESSAGES`. Dự án chọn Node 24 qua `engines` trong `package.json`.

**Giới hạn:** Vercel không có ổ đĩa bền nên cơ sở dữ liệu nằm trong bộ nhớ của từng phiên bản hàm. Trợ lý, gợi ý, báo giá, trang chia sẻ chạy bình thường; tài khoản, đơn hàng và lịch sử trò chuyện không được giữ lâu (mất khi hàm bị thu hồi, hoặc khi yêu cầu rơi vào phiên bản khác). Muốn lưu bền: chạy `server/` ở Render, Railway hoặc Fly.io (có ổ đĩa) và đổi `rewrites` trong `vercel.json` thành `{ "source": "/api/(.*)", "destination": "https://<máy-chủ-của-bạn>/api/$1" }` (và tương tự cho `/share/`).

Đã làm: máy chủ tính lại mọi số tiền (giá từ trình duyệt bị bỏ qua), kiểm tồn kho trong giao dịch cơ sở dữ liệu, đơn gửi lại cùng mã không tạo đơn thứ hai, từ chối trường giống số thẻ (chỉ lưu 4 số cuối), mọi truy vấn có tham số, thân yêu cầu tối đa 64 KB, giới hạn tần suất theo địa chỉ và nhóm tuyến, quản trị đăng nhập bằng mật khẩu và mã phiên ngẫu nhiên hết hạn sau 8 giờ, tài khoản khách dùng mật khẩu băm scrypt và mã phiên 30 ngày (chỉ lưu SHA-256 của mã, thử sai quá 10 lần mỗi 15 phút thì tạm khóa), tra đơn và chat tra đơn đều phải đúng chủ đơn, Gemini chỉ nhận tin nhắn đã che thông tin cá nhân, khóa Gemini chỉ nằm trong `.env` và tiêu đề gửi đi, trang chia sẻ thoát ký tự HTML, tiêu đề bảo mật (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`). Nội dung hiển thị luôn đi qua `textContent`. Chưa có: xác minh email, quên mật khẩu và đổi mật khẩu cho tài khoản khách (cần dịch vụ gửi email), xác thực hai lớp cho quản trị, sao lưu tự động; chi tiết ở chương 8 của báo cáo.

## Báo cáo bằng LaTeX

Báo cáo nằm ở [`../bao-cao/`](../bao-cao), dựng bằng **XeLaTeX** (phông OpenType và tiếng Việt):

| Tệp | Việc |
| --- | --- |
| `Bao-cao-Lach-Tach.tex`, `Bao-cao-Lach-Tach-EN.tex` | Tài liệu chính tiếng Việt và tiếng Anh: thứ tự bìa, tóm tắt, mục lục, các chương |
| `thongtin.tex` (Việt), `thongtin-en.tex` (Anh) | **Điền tên nhóm, thành viên khác, học kỳ** tại đây (giảng viên đã điền); bìa, đầu trang, chân trang và siêu dữ liệu PDF lấy từ đó |
| `hcmut.sty` | Kiểu trình bày theo mẫu báo cáo của Trường ĐH Bách khoa TP.HCM: Times New Roman, bìa khung đôi có logo trường (`anh/hcmut.png`), đầu và chân trang, bảng, hình, ghi chú |
| `chuong/*.tex`, `chuong-en/*.tex` | Từng chương tiếng Việt và tiếng Anh; sửa trực tiếp |
| `du-lieu/*.tex`, `du-lieu-en/*.tex` | Bảng số liệu **tự sinh** từ `scripts/report/finance-model.mjs` và `design-facts.mjs`, không sửa tay |
| `hinh/`, `anh/` | PDF vector của logo (`npm run report:hinh`); logo trường; ảnh thật từ Wikimedia Commons |

```bash
npm run report          # sinh lại bảng số liệu rồi chạy latexmk -> ../bao-cao/Bao-cao-Lach-Tach.pdf và Bao-cao-Lach-Tach-EN.pdf
npm run report -- en    # chỉ bản tiếng Anh (vi: chỉ bản tiếng Việt)
```

Hoặc mở thư mục `bao-cao` bằng **VS Code** có extension **LaTeX Workshop**, mở `Bao-cao-Lach-Tach.tex` hoặc `Bao-cao-Lach-Tach-EN.tex` và lưu tệp: báo cáo tự dựng và hiện ở thẻ bên cạnh. Cần cài **TeX Live** (macOS: `brew install texlive`); Overleaf cũng dựng được, chọn trình biên dịch XeLaTeX.

## Slide

`npm run slides` dựng 35 slide, hai ngôn ngữ, vào [`../slides/`](../slides): `Slides-Lach-Tach.pptx` (chữ, bảng, ảnh là đối tượng PowerPoint thật, sửa được), `Slides-Lach-Tach.pdf`, `Ghi-chu-thuyet-trinh.md` và bản tiếng Anh `Slides-Lach-Tach-EN.pptx`, `.pdf`, `Speaker-notes-EN.md`. Cài phông trong `../slides/fonts/` trước khi mở (xem `README.md` ở đó). Số liệu trong slide lấy từ cùng mô hình tài chính của báo cáo.

## Công nghệ

Vite (hai trang, tách mã theo trang), JavaScript thuần (ES modules), `marked` để hiển thị chương Markdown của trang Cách hoạt động, Mermaid CLI để xuất sơ đồ, `node:test` cho kiểm thử. Chữ tự host qua `@fontsource` nên chạy được khi không có mạng: Noto Serif Display (tiêu đề), Bricolage Grotesque (nhãn và con dấu) và Be Vietnam Pro (nội dung) cho cả hai trang.

## Nguồn tham khảo

Danh sách đầy đủ ở [`../bao-cao/chuong/11-tai-lieu-tham-khao.tex`](../bao-cao/chuong/11-tai-lieu-tham-khao.tex). Nguồn chính của phần thanh toán:

- Trang phí merchant của [PayPal Việt Nam](https://www.paypal.com/vn/webapps/mpp/merchant-fees)
- Liên thông QR Việt Nam và Thái Lan: [Viet Nam News](https://vietnamnews.vn/economy/914297/viet-nam-and-thailand-to-complete-qr-payment-in-retail-in-the-two-country.html), [Fintech Futures](https://www.fintechfutures.com/cross-border-payments/thailand-and-vietnam-launch-qr-code-cross-border-payments-link)
- Cơ chế 3-D Secure 2, liability shift: tài liệu của các cổng thanh toán và EMVCo
