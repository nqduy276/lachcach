# Tổng quan: điều gì xảy ra sau nút Thanh toán

Khi khách bấm "Thanh toán", trình duyệt không hề chuyển tiền. Nó chỉ gửi một yêu cầu, rồi một chuỗi các bên (cổng thanh toán, ngân hàng, mạng thẻ) trao đổi thông điệp để trả lời ba câu hỏi: thẻ hay tài khoản này có thật không, khách có đủ tiền không, và tiền sẽ đi từ đâu tới đâu, vào lúc nào.

Hiểu được chuỗi này là chìa khóa để so sánh Visa, PayPal, ví điện tử hay VietQR: chúng khác nhau ở chỗ **ai tham gia**, **thông điệp đi đường nào** và **tiền đi đường nào**.

## Ai tham gia

| Bên | Vai trò | Ví dụ |
|---|---|---|
| Khách hàng (chủ thẻ) | Người trả tiền | Người mua trên website |
| Merchant | Người bán, chủ website | Cửa hàng Lách Tách trong demo |
| Cổng thanh toán (PSP) | Nhận dữ liệu thẻ an toàn, nói chuyện với ngân hàng thay cho cửa hàng | Stripe, Adyen, VNPay, OnePay |
| Ngân hàng thanh toán (acquirer) | Ngân hàng của cửa hàng, chịu trách nhiệm đưa tiền về cho cửa hàng | Ngân hàng mở tài khoản merchant |
| Mạng thẻ | Định tuyến thông điệp và bù trừ giữa các ngân hàng | Visa, Mastercard, JCB |
| Ngân hàng phát hành (issuer) | Ngân hàng đã phát hành thẻ cho khách, giữ tiền của khách | Ngân hàng của chủ thẻ |

Với ví như PayPal, ba bên cuối (PSP, acquirer, issuer) gộp vào **một** tổ chức. Đó là lý do luồng PayPal ngắn hơn luồng thẻ rất nhiều.

![Sơ đồ 01. Hệ sinh thái thanh toán thẻ: pha ủy quyền chỉ có thông điệp, pha quyết toán mới có tiền thật.](../diagrams/01-he-sinh-thai-the.svg)

## Ba việc khác nhau mà hay bị nhầm thành một

| Giai đoạn | Xảy ra khi nào | Điều gì thật sự diễn ra | Tiền đã di chuyển chưa |
|---|---|---|---|
| Ủy quyền (authorization) | Vài giây sau khi bấm Thanh toán | Ngân hàng phát hành đồng ý và giữ chỗ số tiền | Chưa |
| Ghi nhận (capture) | Khi cửa hàng giao hàng | Cửa hàng yêu cầu thu tiền thật | Chưa |
| Clearing và settlement | Cuối ngày, 1 đến 3 ngày làm việc | Các ngân hàng đối chiếu và chuyển tiền, trừ phí | **Rồi** |

Vì vậy một đơn hàng có thể "thanh toán thành công" trên màn hình nhưng tiền chưa về tài khoản cửa hàng. Trong demo, bạn sẽ thấy hai bước cuối không tự chạy: phải bấm "Giao hàng và capture" rồi "Chạy quyết toán cuối ngày", đúng như ngoài đời.

## Hai hướng trả tiền

- **Kéo tiền (pull):** khách đồng ý cho cửa hàng hoặc PSP "kéo" tiền từ tài khoản của mình. Thẻ là ví dụ điển hình. Ưu điểm là khách được bảo vệ (có thể khiếu nại, hoàn tiền). Nhược điểm là có gian lận và tranh chấp (chargeback), nên phải có nhiều lớp xác thực.
- **Đẩy tiền (push):** khách chủ động chuyển tiền, như quét VietQR. Ưu điểm là nhanh, phí thấp, không có chargeback. Nhược điểm là giao dịch không hoàn tác được, nên khách phải tự kiểm tra người nhận.

## Bốn đường ray (rails) thường gặp

| Đường ray | Đại diện | Đặc điểm chính |
|---|---|---|
| Mạng thẻ | Visa, Mastercard | Phủ toàn cầu, có chargeback, phí theo tầng (interchange, phí mạng thẻ, phí PSP) |
| Ví trung gian | PayPal | Sổ cái nội bộ, tức thì, cửa hàng không thấy dữ liệu thẻ |
| Ví token hóa | Apple Pay, Google Pay | Đi trên đường ray thẻ nhưng thẻ được thay bằng token |
| Chuyển khoản nhanh nội địa | VietQR qua NAPAS | Vài giây, 24/7, chỉ trong nước (đang liên thông thêm một số nước) |

## Vòng đời của một giao dịch

Mọi phương thức trong demo đều dùng chung một máy trạng thái. Đường thành công đi qua năm chặng. Thất bại hoặc hủy có thể xảy ra ở các chặng đầu, và khi đó **không có khoản tiền nào bị thu**.

![Sơ đồ 06. Máy trạng thái của giao dịch, sinh tự động từ mã nguồn.](../diagrams/06-may-trang-thai.svg)

## Cách đọc phần còn lại

- **Thẻ Visa/Mastercard** là chuẩn gốc của thanh toán trực tuyến, nên được giải thích kỹ nhất.
- **PayPal** cho thấy mô hình ví: bớt bên trung gian, đổi lại phí cao hơn và phụ thuộc một tổ chức.
- **Apple Pay và Google Pay** cho thấy token hóa: cùng đường ray thẻ nhưng an toàn hơn.
- **VietQR** cho thấy mô hình đẩy tiền nội địa.
- **Đa quốc gia** gom các vấn đề khiến một giao dịch đi qua biên giới dù hàng chỉ giao trong nước: PayPal luôn tính bằng USD, thẻ chạy trên mạng toàn cầu, thẻ phát hành ở nước ngoài, tiền tệ, phí xuyên biên giới, tuân thủ.
