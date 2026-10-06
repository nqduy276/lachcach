# Thanh toán đa quốc gia

Lách Tách chỉ giao hàng trong nước Việt Nam, nhưng thanh toán vẫn có phần đi qua biên giới: PayPal tại Việt Nam luôn là giao dịch quốc tế (tính bằng USD, quy đổi về VND), và thẻ chạy trên mạng Visa, Mastercard toàn cầu, kể cả thẻ do ngân hàng nước ngoài phát hành. Khi tiền đi qua hai nước có thêm bốn lớp phức tạp: **tiền tệ**, **phí xuyên biên giới**, **đường ray phù hợp với từng thị trường** và **tuân thủ pháp lý**. Đó là lý do trang Cách hoạt động có lựa chọn "Thẻ hoặc tài khoản của khách ở" (Việt Nam, Hoa Kỳ, Nhật Bản, Đức) để so sánh cơ chế.

## Hai loại tiền trong một giao dịch

- **Tiền tệ hiển thị (presentment currency):** loại tiền khách thấy và bị tính, ví dụ USD.
- **Tiền tệ quyết toán (settlement currency):** loại tiền cửa hàng nhận, ví dụ VND.

Nếu hai loại khác nhau, có một bước **quy đổi**. Người thực hiện và tỷ giá áp dụng quyết định chi phí:

| Cách làm | Ai quy đổi | Lưu ý |
|---|---|---|
| Cửa hàng niêm yết bằng ngoại tệ, nhận VND | Acquirer hoặc PSP | Tỷ giá có cộng chênh lệch, thường khoảng 1% đến vài %. Khách thấy giá ổn định, cửa hàng chịu chênh lệch |
| Khách trả bằng VND cho cửa hàng nước ngoài | Ngân hàng phát hành của khách | Khách chịu phí chuyển đổi ngoại tệ trên sao kê |
| Dynamic Currency Conversion (DCC) | Thiết bị hoặc PSP đề nghị khách trả bằng tiền của họ ngay lúc thanh toán | Tiện cho khách nhưng tỷ giá thường kém hơn. Nên cho khách lựa chọn rõ ràng |
| Ví (PayPal) | PayPal | Quy đổi khi rút tiền; phí quy đổi tính trên tỷ giá gốc |

Trong demo, tỷ giá là số **cố định minh họa**. Mỗi bước quy đổi có một dòng "Chênh lệch tỷ giá" trong bảng chia phí.

## Phí xuyên biên giới

Thẻ phát hành ở nước khác với nước của cửa hàng thường phát sinh:

- **Interchange cao hơn**, vì ngân hàng phát hành coi giao dịch quốc tế rủi ro hơn.
- **Phụ phí của mạng thẻ** cho giao dịch xuyên biên giới (cross-border assessment).
- **Chênh lệch tỷ giá** nếu có quy đổi.

Hãy thử: chọn khách ở Việt Nam rồi chuyển sang Hoa Kỳ với cùng giỏ hàng và cùng thẻ, sau đó so sánh tổng phí trong biên nhận hoặc ở trang "Phí và so sánh".

![Sơ đồ 10. Bốn đường ray cho một khoản thanh toán xuyên biên giới: thẻ, ví trung gian, chuyển khoản ngân hàng và QR liên thông.](../diagrams/10-duong-ray-xuyen-bien-gioi.svg)

## Bốn đường ray và khi nào dùng

| Đường ray | Hợp với | Hạn chế |
|---|---|---|
| Mạng thẻ | Bán lẻ online cho khách toàn cầu | Phí xuyên biên giới, chargeback, cần 3DS ở nơi có quy định SCA |
| Ví trung gian (PayPal) | Khách cần tin tưởng, không muốn đưa thẻ cho cửa hàng lạ | Phí cao, tiền kẹt trong ví đến khi rút |
| Chuyển khoản quốc tế (SWIFT) | Đơn giá trị lớn, B2B | Chậm (1 đến 3 ngày), phí cố định cao, qua ngân hàng đại lý, khó đối soát tự động |
| QR liên thông | Du lịch, bán lẻ giữa hai nước đã kết nối | Chỉ có giữa các cặp nước đã ký kết, ví dụ Việt Nam và Thái Lan |

## Mỗi thị trường có "món" riêng

Thẻ quốc tế không phải lúc nào cũng là lựa chọn số một ở thị trường địa phương. Một cửa hàng bán toàn cầu thường cần vài phương thức nội địa:

| Thị trường | Phương thức phổ biến |
|---|---|
| Việt Nam | VietQR và chuyển khoản nhanh, thẻ nội địa qua NAPAS, ví như MoMo, ZaloPay |
| Hoa Kỳ | Thẻ tín dụng, Apple Pay, PayPal |
| Châu Âu | Thẻ kèm 3DS, chuyển khoản SEPA, iDEAL (Hà Lan), Bancontact (Bỉ) |
| Nhật Bản | Thẻ (nhiều người dùng JCB), thanh toán tại cửa hàng tiện lợi |
| Trung Quốc | Alipay, WeChat Pay, UnionPay |
| Ấn Độ | UPI |
| Brazil | Pix |

Đây là lý do cổng thanh toán "đa phương thức" có giá trị: cửa hàng tích hợp một lần, PSP lo phần nối với từng đường ray.

## Tuân thủ và pháp lý

Những điều kiện dưới đây không hiện ra trong giao diện demo, nhưng quyết định cửa hàng có được bán hay không:

- **KYC và chống rửa tiền (AML):** PSP và ngân hàng phải xác minh cửa hàng và theo dõi giao dịch bất thường.
- **Sàng lọc danh sách trừng phạt:** giao dịch với cá nhân hoặc quốc gia bị cấm vận bị chặn.
- **Xác thực mạnh (SCA, PSD2):** bắt buộc với phần lớn thanh toán điện tử của khách ở Khu vực Kinh tế châu Âu.
- **Bảo vệ dữ liệu cá nhân:** GDPR ở châu Âu; ở Việt Nam là Nghị định 13/2023/NĐ-CP. Dữ liệu khách ở đâu, chuyển đi đâu đều có quy định.
- **Quy định ngoại hối và thuế** của nước cửa hàng: cần xem quy định của Ngân hàng Nhà nước về trung gian thanh toán và ngoại hối trước khi nhận tiền nước ngoài.

## Thời gian tiền về

| Phương thức | Thường mất |
|---|---|
| Thẻ (qua acquirer trong nước) | T+1 đến T+3 ngày làm việc |
| PayPal | Tức thì trong số dư; rút về ngân hàng vài ngày |
| SWIFT | 1 đến 3 ngày, hoặc lâu hơn khi qua nhiều ngân hàng đại lý |
| QR liên thông | Vài giây đến khách và cửa hàng; ngân hàng quyết toán sau |

## Checklist khi chọn phương thức cho thị trường mới

1. Khách ở đó quen trả bằng gì? (Đừng chỉ bật thẻ.)
2. Loại tiền nào khách thấy, loại nào cửa hàng nhận, và ai quy đổi?
3. Tổng phí hiệu dụng cho **đơn điển hình** của cửa hàng là bao nhiêu (không chỉ tỷ lệ phần trăm, còn có phí cố định)?
4. Có chargeback không, và cửa hàng phải chuẩn bị bằng chứng gì?
5. Tiền về sau bao lâu và bằng tiền gì?
6. Quy định địa phương nào áp dụng (SCA, dữ liệu, ngoại hối)?
