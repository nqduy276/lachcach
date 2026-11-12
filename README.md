# Lách Tách: cửa hàng cà phê và trà Việt, kèm trang "Sau nút Thanh toán"

Đồ án môn **Thương mại điện tử** (CO3027), mô hình **B2C**. Lách Tách bán cà phê rang xay và trà sao tay theo mẻ nhỏ, kèm dụng cụ pha và hộp quà; mỗi gói in ngày rang hoặc ngày sao. Dự án gồm **hai trang** và một **máy chủ API nhỏ** (Node + SQLite) cho các tính năng cần dữ liệu thật:

| Trang                  | File                           | Dùng để                                                                                                                                                                         |
| ---------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cửa hàng Lách Tách** | `frontend/index.html`          | Website bán hàng hoàn chỉnh: duyệt sản phẩm, chọn gu, giỏ hàng, thanh toán chạy qua engine, đơn hàng; kèm khu quản trị (sản phẩm, đơn hàng, dashboard)                          |
| **Cách hoạt động**     | `frontend/cach-hoat-dong.html` | Trang biểu diễn cơ chế đằng sau nút "Thanh toán": sơ đồ tuần tự vẽ trực tiếp, giải thích, so sánh phí, thư viện sơ đồ. Đây là trang để **thuyết trình** phần thanh toán điện tử |

Cửa hàng trông như một web bán hàng bình thường và **không hiện chi tiết kỹ thuật cho khách**. Phần chạy phía sau (kịch bản thẻ thử, nhật ký từng thông điệp, điều khiển đơn) nằm ở **Hậu trường**, chỉ mở khi người trình bày gọi.

> Ở chế độ mặc định (`STORE_MODE=demo`), mọi giao dịch đều là **mô phỏng**: không có tiền thật, không kết nối ngân hàng hay mạng thẻ. Khi chạy cùng máy chủ, thông tin khách và đơn hàng được lưu vào cơ sở dữ liệu SQLite trên máy bạn (không có số thẻ, chỉ 4 số cuối); không có máy chủ thì cửa hàng chạy trong trình duyệt như một trang tĩnh. Tỷ lệ phí và tỷ giá là số minh họa (riêng phí PayPal Việt Nam 4,40% + 0,30 USD lấy từ [trang biểu phí của PayPal](https://www.paypal.com/vn/webapps/mpp/merchant-fees), cập nhật 28/05/2026). Thông tin vùng trồng và nhà cung cấp là nội dung minh họa.
>
> Đặt `STORE_MODE=live` để **bán thật**: thanh toán khi nhận hàng và chuyển khoản (mã VietQR), chủ cửa hàng xử lý đơn ở khu quản trị, có đánh giá của người mua thật, trang chính sách, liên hệ, sao lưu hằng ngày và trang sản phẩm cho công cụ tìm kiếm. Cần máy chủ có ổ đĩa bền (không chạy được trên Vercel). Hướng dẫn đầy đủ và danh sách việc trước khi mở bán: [`../tai-lieu/VAN-HANH.md`](../tai-lieu/VAN-HANH.md).

## Chạy thử

Cần Node.js 24 trở lên (máy chủ dùng `node:sqlite` có sẵn trong Node, không cần cài cơ sở dữ liệu riêng).

```bash
npm ci
npm run dev         # chạy hết: máy chủ API (cổng 8787) rồi giao diện http://localhost:5173
```

`npm run dev` mở máy chủ trước, giao diện sau, nên trợ lý, tài khoản và ưu đãi hiện ngay từ lần mở đầu. Không có máy chủ thì các tính năng đó tự ẩn (cửa hàng vẫn chạy); muốn chỉ chạy giao diện: `npm run dev:web`. Một cổng duy nhất, giống bản triển khai thật: `npm run start` (dựng `dist/` rồi để máy chủ phục vụ cả trang lẫn API ở http://localhost:8787). Mở Hậu trường (Alt + Shift + H) hoặc `#/quan-tri`; mật khẩu quản trị mặc định `lachtach-demo`, nút "Nạp dữ liệu mẫu" tạo 90 ngày đơn hàng để dashboard có số liệu.

**Bật Gemini cho trợ lý và gợi ý bằng lời (tùy chọn):** lấy khóa miễn phí ở https://aistudio.google.com/apikey, sao chép `.env.example` thành `.env`, điền `GEMINI_API_KEY=...`, chạy `npm run ai:check` để thử khóa, rồi `npm run dev`. Máy chủ in "Trợ lý AI: bật" khi nhận được khóa. Không có khóa thì trợ lý trả lời bằng luật như cũ. Tệp `.env` không được đưa vào git; đừng dán khóa vào mã nguồn hay trò chuyện.

| Lệnh                   | Việc làm                                                                                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | **Chạy hết**: máy chủ API rồi giao diện (proxy `/api` và `/share` sang cổng 8787), log gom một cửa sổ; Ctrl + C tắt cả hai. Đổi cổng API bằng `API_PORT`                                                                                                          |
| `npm run dev:web`      | Chỉ chạy giao diện (không máy chủ)                                                                                                                                                                                                                                |
| `npm run api`          | Chỉ chạy máy chủ API và cơ sở dữ liệu (`backend/`, `database/`)                                                                                                                                                                                                   |
| `npm run ai:check`     | Thử khóa Gemini: gửi một câu chào và báo kết quả hoặc lỗi                                                                                                                                                                                                         |
| `npm run build`        | Dựng bản tĩnh vào `dist/` gồm cả hai trang                                                                                                                                                                                                                        |
| `npm run start`        | `build` rồi phục vụ `dist/` và API trên cùng một cổng                                                                                                                                                                                                             |
| `npm run preview`      | Xem bản dựng tĩnh (không có API)                                                                                                                                                                                                                                  |
| `npm test`             | Chạy hơn 100 bài kiểm thử: thanh toán, các luồng, giỏ hàng, kho sản phẩm, gợi ý, phân tích, mô hình tài chính, logo, bộ biểu tượng, phông chữ, máy chủ (giá, tài khoản khách, gợi ý, chatbot, đơn hàng, quản trị, giới hạn), Gemini (máy chủ giả, không gọi mạng) |
| `npm run e2e`          | Kiểm thử trình duyệt thật (Puppeteer): mở cửa hàng cùng máy chủ, chat, tạo tài khoản, đặt đơn bằng tài khoản, đăng nhập lại, quản trị                                                                                                                             |
| `npm run e2e:live`     | Kiểm thử trình duyệt thật cho cửa hàng bán thật: chưa cấu hình thì chưa nhận đơn, đặt đơn chuyển khoản có mã VietQR, chủ cửa hàng nhận tiền và giao hàng, khách hủy đơn COD                                                                                       |
| `npm run format`       | Định dạng mã bằng Prettier (`npm run format:check` chỉ kiểm tra)                                                                                                                                                                                                  |
| `npm run diagrams`     | Sinh lại sơ đồ (`.mmd`, `.svg`, `.png`) vào `docs/diagrams` và `docs/WORKFLOWS.md`                                                                                                                                                                                |
| `npm run font`         | Dựng phông Lách Tách Display (TTF, WOFF) và đường nét chữ của logo từ `scripts/fonts`                                                                                                                                                                             |
| `npm run brand`        | Xuất logo và favicon từ một bản vẽ duy nhất (`frontend/src/common/brand.js`)                                                                                                                                                                                      |
| `npm run screens`      | Chụp ảnh giao diện thật vào `../tai-lieu/anh-chup` (cần `npm run build`; tự chạy máy chủ thật với dữ liệu mẫu)                                                                                                                                                    |
| `npm run finance`      | Tính mô hình tài chính (BEP, dự báo) cho báo cáo                                                                                                                                                                                                                  |
| `npm run design-facts` | Đo tỷ lệ tương phản WCAG của bảng màu                                                                                                                                                                                                                             |
| `npm run report`       | Dựng báo cáo PDF bằng LaTeX (XeLaTeX qua latexmk) từ `../bao-cao/`                                                                                                                                                                                                |
| `npm run report:hinh`  | Xuất cành cà phê, cành trà và logo sang PDF vector cho bìa báo cáo (cần `rsvg-convert`)                                                                                                                                                                           |
| `npm run slides`       | Dựng slide: PDF, PowerPoint sửa được (`.pptx`) và ghi chú trình bày vào `../slides/`                                                                                                                                                                              |
| `npm run nop-bai`      | Gom bài nộp vào `../nop-bai/`: báo cáo PDF, mã LaTeX, mã nguồn, slide, kịch bản video, bảng đối chiếu yêu cầu                                                                                                                                                     |

Biến môi trường của máy chủ (đặt trong `web/.env`, mẫu ở `.env.example`): `PORT` (8787), `DB_PATH` (`database/data/lachtach.db`), `ADMIN_PASSWORD` (`lachtach-demo`, **phải đổi** khi đưa lên mạng), `PUBLIC_URL` (địa chỉ công khai cho trang chia sẻ và danh mục), `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-3.5-flash-lite`), `GEMINI_DAILY_LIMIT` (300), `CHAT_RETENTION_DAYS` (30: số ngày giữ lịch sử trò chuyện của khách đã đăng nhập; khách chưa đăng nhập không được lưu), `CHAT_KEEP_MESSAGES` (50). Danh sách đầy đủ ở [`../tai-lieu/API.md`](../tai-lieu/API.md).

Mã giảm giá thử: `LACHTACH10` (giảm 10%, tối đa 100.000 ₫) và `FREESHIP`.

## Cửa hàng có gì

- **Thương hiệu "tem giấy":** tên Lách Tách (tiếng hạt cà phê nứt vỏ khi rang, và chiếc tách); câu chào "Từ tiếng lách tách đầu tiên đến ngụm cuối cùng."; logo là hình giọt chia đôi bằng đường cong chữ S, nửa hạt cà phê, nửa lá trà; **phông chữ riêng Lách Tách Display** do nhóm tự dựng bằng mã (`scripts/fonts`); bảng màu bảy màu của bao bì in; **53 biểu tượng tự vẽ** theo lối in hai màu lệch khớp; 13 hình sản phẩm có nhãn chữ, con dấu ngày rang và bộ phận chuyển động. Khi rê vào một sản phẩm, **nền trang đổi theo món đó**. Trang **Bộ nhận diện** (`#/nhan-dien`, mở từ Hậu trường) gom logo, màu, chữ, biểu tượng và hình sản phẩm.
- **Trang chủ:** hero ảnh chia hai nửa "Cà phê" và "Trà" gặp nhau ở đường cong chữ S; cam kết, chọn nhanh theo gu, nhóm hàng, sản phẩm được chọn nhiều, câu chuyện "vì sao có cả trà", ba cách pha cơ bản, hộp quà. **Ảnh thật** từ Wikimedia Commons, mỗi ảnh có dòng ghi nguồn bấm được (`frontend/src/shop/ui/photos.js`).
- **Cửa hàng và trang sản phẩm:** 27 sản phẩm trong 4 nhóm, lọc, sắp xếp, tìm kiếm có gợi ý; phiếu hạt và phiếu trà, công thức pha, gợi ý mua kèm, ngày giao dự kiến.
- **Chọn gu** (`#/chon-gu`): bài bốn câu, ba kết quả kèm điểm khớp và lý do bằng lời.
- **Giỏ hàng, thanh toán 3 bước, đơn hàng:** giao hàng trong nước Việt Nam, giá VND, bốn phương thức thanh toán (PayPal luôn đi đường quốc tế và tính bằng USD), theo dõi đơn.
- **Tài khoản khách** (`#/tai-khoan`, nút người ở đầu trang): tạo tài khoản và đăng nhập (mật khẩu băm scrypt); trang tài khoản có hạng thành viên và tiến độ lên hạng, mã giới thiệu, thông tin giao hàng điền sẵn và đơn đã đặt (đọc từ máy chủ). **Ưu đãi cá nhân (khách mới, hạng Bạc/Vàng, giới thiệu bạn bè) gắn với tài khoản đăng nhập**; khách chưa đăng nhập vẫn mua được, chỉ không có ưu đãi cá nhân và được mời đăng nhập. Khách từng mua mà chưa có tài khoản nhận lại email bằng mã một đơn đã đặt.
- **Khu quản trị** (`#/quan-tri`): đăng nhập, dashboard (doanh thu, phễu, phí theo phương thức, nhận xét tự động, BEP trực tiếp, khách hàng và hạng thành viên, kênh chia sẻ), quản lý sản phẩm, quản lý đơn (xác nhận giao hàng, quyết toán), nạp và xóa dữ liệu mẫu.
- **Hậu trường** (nút ở chân trang hoặc phím **Alt + Shift + H**): chọn kịch bản thẻ thử, xem nhật ký giao dịch, điều khiển đơn, liên kết tới quản trị và trang Cách hoạt động.

### Sáu tính năng nâng cao (cần máy chủ)

| Tính năng                                                                                                                                                                                                                                                                                                                                 | Nơi cài đặt                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Gợi ý bằng thuật toán + AI:** chấm điểm theo gu, cộng "khách thường mua kèm" (lọc cộng tác theo món, cần ≥ 5 đơn, dưới đó dùng luật); khách có thể **kể bằng lời** ("trà thơm nhẹ buổi tối, tầm 150 nghìn"), Gemini đọc hiểu thành bộ gu rồi thuật toán xếp hạng (không có khóa thì đọc bằng từ khóa)                                   | `backend/services/recommend.js`, `shared/commerce/recommend.js`, `frontend/src/shop/pages/quiz.js`       |
| **Chatbot (luật + Gemini):** lớp luật trả lời chắc chắn (tra đơn có xác thực, vận chuyển, thanh toán, pha chế, đổi trả, chuyển người thật); có khóa thì Gemini diễn đạt tự nhiên và trả lời câu hỏi tự do, chỉ dựa trên dữ liệu cửa hàng; tin nhắn được che email, số điện thoại, mã đơn trước khi gửi; lỗi AI thì dùng lại câu theo luật | `backend/services/chatbot.js`, `backend/services/gemini.js`, `frontend/src/shop/ui/chat.js`              |
| **Giá cá nhân hóa:** hạng thành viên, ưu đãi khách mới, thưởng giới thiệu, **gắn với tài khoản đăng nhập**; máy chủ tính lại mọi số tiền và có chốt chặn (≤ 12%, ≤ 150.000 ₫, không thấp hơn giá vốn + 10%)                                                                                                                               | `backend/services/pricing.js`, `backend/services/accounts.js`, `frontend/src/shop/logic/live-pricing.js` |
| **Ưu tiên điện thoại:** bố cục một cột trên màn hẹp, hero xếp chồng, hàng danh mục cuộn ngang, ngăn kéo giỏ hàng toàn chiều cao, biểu mẫu thanh toán đủ rộng để chạm, hiệu ứng rê chuột chỉ bật với chuột; kiểm tra ở 390 px không có thanh cuộn ngang; khung chat gần kín chiều rộng trên điện thoại                                     | `frontend/src/shop/styles/`, `frontend/src/shop/styles/server.css`                                       |
| **Thương mại xã hội:** trang chia sẻ có thẻ Open Graph (Facebook, Zalo), link giới thiệu, danh mục CSV và JSON cho TikTok Shop và Facebook                                                                                                                                                                                                | `backend/services/social.js`, `frontend/src/shop/ui/social.js`                                           |
| **Dashboard phân tích:** số liệu tính ở máy chủ từ cơ sở dữ liệu                                                                                                                                                                                                                                                                          | `backend/services/analytics.js`, `shared/commerce/analytics.js`                                          |

Danh sách API: [`api/README.md`](api/README.md).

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
  tai-lieu/    ARCHITECTURE.md, CHECKLIST.md, DEMO-SCRIPT.md, KICH-BAN-VIDEO.md, anh-chup/
  nop-bai/     bài nộp gom lại (npm run nop-bai; không đưa vào git)
```

Bên trong `web/`, mã chia thành năm lớp rõ ràng (ranh giới được `tests/architecture.test.js` canh giữ):

```
frontend/   Giao diện (Vite): trình duyệt chạy, không bao giờ import máy chủ hay cơ sở dữ liệu
  index.html, cach-hoat-dong.html, vite.config.js, public/ (logo, favicon, tiêu đề bảo mật _headers)
  src/shop/       cửa hàng: pages/ (trang) state/ (dữ liệu, gọi máy chủ) logic/ ui/ (thành phần) art/ styles/
  src/explainer/  trang Cách hoạt động
  src/common/     dùng chung hai trang: dựng DOM, cửa sổ xác thực, logo, con dấu
  src/data/       dữ liệu chỉ của giao diện (chính sách, danh mục sơ đồ)   src/assets/ phông, ảnh
api/        Cổng vào HTTP: index.js (Vercel Function) và README.md (hợp đồng API, được test đối chiếu với mã)
backend/    Máy chủ Node (chỉ dùng mô-đun có sẵn): app.js lắp ráp, server.js khởi động, config.js
  http/           bộ định tuyến, kiểm tra dữ liệu vào, phục vụ tệp tĩnh, routes/ (mỗi nhóm tuyến một tệp)
  services/       nghiệp vụ: tài khoản, đơn hàng, đánh giá, cài đặt cửa hàng, giá, gợi ý, trợ lý, Gemini, chia sẻ, SEO
  jobs/           việc chạy nền: dọn dữ liệu, hủy đơn chuyển khoản quá hạn, sao lưu hằng ngày
database/   SQLite: connection.js, schema.js, migrations.js, repositories/ (mọi câu SQL), seeds/ (dữ liệu mẫu), backup.js, data/ (tệp .db, không vào git)
shared/     Mã thuần chạy được ở cả trình duyệt lẫn Node, có test: domain/ (thanh toán, phí, rủi ro) flows/ engine/ data/ (danh mục, vị, biểu phí) commerce/ (tính giá, gợi ý, phân tích)
docs/       Nội dung đọc của trang Cách hoạt động: co-che/ (7 chương), diagrams/ (13 sơ đồ), WORKFLOWS.md
tests/      Kiểm thử theo lớp: shared/ frontend/ backend/, architecture.test.js, api-docs.test.js, e2e/ (trình duyệt thật)
scripts/    Công cụ dựng: fonts/, assets/, report/, docs/; paths.mjs giữ vị trí các thư mục
```

Chiều phụ thuộc chỉ đi một hướng: `frontend → shared`, `api → backend → database → shared`. Mỗi lớp có README riêng: [`frontend/`](frontend/README.md), [`api/`](api/README.md), [`backend/`](backend/README.md), [`database/`](database/README.md), [`shared/`](shared/README.md).

Điểm thiết kế chính: **luồng thanh toán là dữ liệu**. Giao diện, kiểm thử, sơ đồ tuần tự và `docs/WORKFLOWS.md` đều đọc từ cùng một nơi (`shared/flows`) nên không bao giờ lệch nhau. Logic tính giá, gợi ý, phân tích và máy trạng thái thanh toán là hàm thuần dùng chung cho trình duyệt và máy chủ, nên máy chủ tính lại đúng cách trình duyệt tính. Mọi bảng tài chính trong báo cáo do `scripts/report/finance-model.mjs` tính từ catalog và biểu phí, nên báo cáo, slide, dashboard và mã nguồn luôn khớp; liên kết nguồn và bảng "nguồn của từng số liệu" nằm ở `scripts/report/sources.mjs`.

Tài liệu kiến trúc chi tiết: [`../tai-lieu/ARCHITECTURE.md`](../tai-lieu/ARCHITECTURE.md). Kịch bản thuyết trình 7 phút: [`../tai-lieu/DEMO-SCRIPT.md`](../tai-lieu/DEMO-SCRIPT.md). Bảng đối chiếu yêu cầu của giáo viên: [`../tai-lieu/KIEM-TRA-YEU-CAU-GIAO-VIEN.md`](../tai-lieu/KIEM-TRA-YEU-CAU-GIAO-VIEN.md).

## Triển khai và bảo mật

**Chạy bán thật bằng Docker:** `docker build -t lach-tach .` rồi `docker run -p 8787:8787 -v lachtach-data:/data -e ADMIN_PASSWORD='mật khẩu dài ít nhất 12 ký tự' lach-tach` (ổ đĩa `/data` giữ cơ sở dữ liệu và bản sao lưu). Có sẵn `fly.toml` (Fly.io) và `render.yaml` (Render). Chi tiết ở `../tai-lieu/VAN-HANH.md`.

`npm run build` tạo `dist/` gồm các tệp tĩnh (Netlify hoặc Cloudflare Pages: `netlify.toml`, `frontend/public/_headers`). Phần máy chủ (`backend/`) cần một nơi chạy Node 24 có ổ đĩa bền cho tệp SQLite (một máy ảo nhỏ, hoặc dịch vụ như Fly.io, Railway, Render); `npm run start` phục vụ cả hai trên một cổng, và `netlify.toml` có thể chuyển `/api/*` sang máy chủ ấy. Chưa triển khai công khai.

Đã làm: máy chủ tính lại mọi số tiền (giá từ trình duyệt bị bỏ qua), kiểm tồn kho trong giao dịch cơ sở dữ liệu, đơn gửi lại cùng mã không tạo đơn thứ hai, từ chối trường giống số thẻ (chỉ lưu 4 số cuối), mọi truy vấn có tham số, thân yêu cầu tối đa 64 KB, giới hạn tần suất theo địa chỉ và nhóm tuyến, quản trị đăng nhập bằng mật khẩu và mã phiên ngẫu nhiên hết hạn sau 8 giờ, tài khoản khách dùng mật khẩu băm scrypt và mã phiên 30 ngày (chỉ lưu SHA-256 của mã, thử sai quá 10 lần mỗi 15 phút thì tạm khóa), tra đơn và chat tra đơn đều phải đúng chủ đơn, Gemini chỉ nhận tin nhắn đã che thông tin cá nhân, khóa Gemini chỉ nằm trong `.env` và tiêu đề gửi đi, trang chia sẻ thoát ký tự HTML, tiêu đề bảo mật (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`). Nội dung hiển thị luôn đi qua `textContent`. Chưa có: xác minh email, quên mật khẩu và đổi mật khẩu cho tài khoản khách (cần dịch vụ gửi email), xác thực hai lớp cho quản trị, sao lưu tự động; chi tiết ở chương 8 của báo cáo.

## Báo cáo bằng LaTeX

Báo cáo nằm ở [`../bao-cao/`](../bao-cao), dựng bằng **XeLaTeX** (phông OpenType và tiếng Việt):

| Tệp                                                 | Việc                                                                                                                                                                    |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Bao-cao-Lach-Tach.tex`, `Bao-cao-Lach-Tach-EN.tex` | Tài liệu chính tiếng Việt và tiếng Anh: thứ tự bìa, tóm tắt, mục lục, các chương                                                                                        |
| `thongtin.tex` (Việt), `thongtin-en.tex` (Anh)      | **Điền tên nhóm, thành viên khác, học kỳ** tại đây (giảng viên đã điền); bìa, đầu trang, chân trang và siêu dữ liệu PDF lấy từ đó                                       |
| `hcmut.sty`                                         | Kiểu trình bày theo mẫu báo cáo của Trường ĐH Bách khoa TP.HCM: Times New Roman, bìa khung đôi có logo trường (`anh/hcmut.png`), đầu và chân trang, bảng, hình, ghi chú |
| `chuong/*.tex`, `chuong-en/*.tex`                   | Từng chương tiếng Việt và tiếng Anh; sửa trực tiếp                                                                                                                      |
| `du-lieu/*.tex`, `du-lieu-en/*.tex`                 | Bảng số liệu **tự sinh** từ `scripts/report/finance-model.mjs` và `design-facts.mjs`, không sửa tay                                                                     |
| `hinh/`, `anh/`                                     | PDF vector của logo (`npm run report:hinh`); logo trường; ảnh thật từ Wikimedia Commons                                                                                 |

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
