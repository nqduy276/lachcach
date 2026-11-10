# PayPal: mô hình ví trung gian

Thẻ cần nhiều bên vì tiền nằm rải rác ở nhiều ngân hàng. PayPal đi theo hướng ngược lại: **giữ tài khoản của cả người mua lẫn người bán trong cùng một hệ thống**. Khi hai bên cùng có tài khoản ở PayPal, chuyển tiền giữa họ chỉ là một dòng ghi sổ, không cần chờ ngân hàng.

## So với mô hình thẻ

| | Thẻ Visa/Mastercard | PayPal |
|---|---|---|
| Số bên | Bốn bên cộng mạng thẻ | Ba bên: người mua, PayPal, người bán |
| Ai giữ tài khoản | Nhiều ngân hàng khác nhau | PayPal giữ cả hai đầu |
| Cửa hàng có thấy dữ liệu thẻ không | Chỉ thấy token | Không thấy gì: không thẻ, không tài khoản ngân hàng |
| Khi nào tiền "về" | Sau clearing và settlement, 1 đến 3 ngày | Ngay trong số dư PayPal; rút về ngân hàng mất thêm vài ngày |
| Xác thực | 3-D Secure của ngân hàng phát hành | Đăng nhập PayPal (mật khẩu hoặc passkey, thêm 2FA) |
| Tranh chấp | Chargeback qua mạng thẻ | Chính sách bảo vệ người mua và người bán của PayPal |

## Luồng Checkout (Orders API v2)

![Sơ đồ 03. Luồng PayPal Checkout: tạo đơn, khách phê duyệt, capture, rồi rút tiền về ngân hàng.](../diagrams/03-paypal-tuan-tu.svg)

1. **Tạo đơn.** Server của cửa hàng gọi `POST /v2/checkout/orders` bằng Client ID và Secret, khai báo số tiền và `intent`. Với `intent = CAPTURE`, tiền được thu ngay sau khi khách đồng ý. PayPal trả về mã đơn và đường dẫn để khách phê duyệt.
2. **Khách phê duyệt.** Khách được đưa sang cửa sổ PayPal (popup hoặc chuyển trang), đăng nhập, chọn nguồn tiền và đồng ý. Toàn bộ bước này diễn ra trên `paypal.com`, cửa hàng không thấy.
3. **Capture.** Sau khi khách quay về, server của cửa hàng gọi `POST /v2/checkout/orders/{id}/capture`. Đơn chỉ được phê duyệt mà chưa capture thì sẽ hết hạn và không có tiền.
4. **Ghi sổ.** PayPal trừ nguồn tiền của khách, cộng số dư PayPal của cửa hàng (đã trừ phí) và gửi webhook `PAYMENT.CAPTURE.COMPLETED`.
5. **Rút tiền.** Cửa hàng rút số dư về tài khoản ngân hàng. Đây mới là lúc tiền chạm vào hệ thống ngân hàng, kèm quy đổi tiền tệ nếu khác loại tiền trong ví.

Trạng thái đơn trong API gồm `CREATED`, `PAYER_ACTION_REQUIRED`, `APPROVED` và `COMPLETED`. Demo ánh xạ chúng vào máy trạng thái chung: khách đồng ý là "đã ủy quyền", capture là "đã ghi nhận", rút tiền là "đã quyết toán".

## Nguồn tiền của khách

Khách chọn nguồn tiền ở cửa sổ PayPal: số dư PayPal, tài khoản ngân hàng hoặc thẻ đã lưu. Nếu là số dư, việc trừ tiền chỉ là ghi sổ. Nếu là thẻ, PayPal phải đi qua mạng thẻ như một merchant khác. Cửa hàng không biết khách đã chọn nguồn nào.

## Phí

Theo trang phí merchant của PayPal Việt Nam, giao dịch thương mại quốc tế tính **4,40% cộng một khoản cố định** (0,30 USD khi nhận bằng USD), và khi phải quy đổi ngoại tệ thì PayPal cộng thêm một khoản trên tỷ giá gốc. Trang này ghi cập nhật ngày 28/05/2026 ([PayPal Việt Nam, phí merchant](https://www.paypal.com/vn/webapps/mpp/merchant-fees)); nên kiểm tra lại biểu phí hiện hành trước khi dùng số liệu cho mục đích thật.

Với đơn nhỏ, khoản cố định và phí quy đổi khiến tổng phí hiệu dụng có thể lên gần 9%. Tại Việt Nam, PayPal không có giao dịch nội địa và không giữ số dư VND, nên **mọi đơn PayPal đều là giao dịch quốc tế tính bằng USD**, kể cả khi khách và cửa hàng cùng ở Việt Nam và hàng chỉ giao trong nước. Hãy thử một đơn nhỏ và xem bảng chia phí trong biên nhận.

## Ưu và nhược điểm cho người bán

- **Ưu:** khách tin tưởng và không cần nhập thẻ; cửa hàng không phải lo PCI DSS cho dữ liệu thẻ; có sẵn ở nhiều thị trường (PayPal giới thiệu là hơn 200 thị trường); hỗ trợ nhiều tiền tệ.
- **Nhược:** phí cao hơn thẻ thông thường; tiền nằm trong hệ thống của PayPal cho đến khi rút; tài khoản có thể bị giữ tiền hoặc hạn chế khi có dấu hiệu bất thường; cửa hàng phụ thuộc vào một tổ chức duy nhất.

## Bảo mật khi tích hợp

- Client Secret chỉ đặt ở server, không bao giờ đưa xuống trình duyệt.
- Số tiền của đơn do **server** tính, không tin số tiền gửi lên từ trình duyệt.
- Xác minh **chữ ký webhook** trước khi tin vào nội dung, vì bất kỳ ai cũng có thể gọi vào địa chỉ webhook của bạn.
- Dùng mã tham chiếu đơn hàng (`reference_id`) để đối soát và tránh ghi nhận hai lần.
