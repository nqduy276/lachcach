# VietQR và chuyển khoản nhanh

Thẻ và PayPal đều là "kéo tiền": khách cho phép một bên lấy tiền từ tài khoản của mình. VietQR là **"đẩy tiền"**: khách tự chuyển khoản từ app ngân hàng, và tiền vào tài khoản cửa hàng gần như ngay lập tức. Không có mạng thẻ, không có pha ủy quyền, không có chargeback.

## Các bên

- **Ngân hàng của khách** (app ngân hàng mà khách dùng để quét mã).
- **NAPAS**, công ty chuyển mạch thanh toán quốc gia, đóng vai trò trung tâm điều phối liên ngân hàng (dịch vụ chuyển nhanh 24/7).
- **Ngân hàng của cửa hàng** (ngân hàng thụ hưởng, nơi nhận tiền).
- **Merchant** nhận thông báo biến động để xác nhận đơn.

## Mã QR thực chất là một chuỗi văn bản

VietQR dựa trên chuẩn QR thanh toán của EMVCo. Mã QR chỉ là một chuỗi **TLV** (Tag, Length, Value) rồi được vẽ thành hình vuông. Cứ hai ký tự là tên trường, hai ký tự tiếp là độ dài, phần còn lại là giá trị.

| Tag | Ý nghĩa | Ví dụ |
|---|---|---|
| `00` | Phiên bản định dạng | `01` |
| `01` | Loại mã: `11` tĩnh, `12` động (có sẵn số tiền) | `12` |
| `38` | Thông tin tài khoản nhận, gồm AID của NAPAS `A000000727`, BIN ngân hàng, số tài khoản, dịch vụ `QRIBFTTA` (chuyển nhanh tới tài khoản) | |
| `53` | Mã tiền tệ ISO 4217 | `704` (VND) |
| `54` | Số tiền | `690000` |
| `58` | Mã quốc gia | `VN` |
| `62` | Thông tin bổ sung, gồm nội dung chuyển khoản | mã đơn hàng |
| `63` | Mã kiểm tra CRC16 để phát hiện quét lỗi | 4 ký tự |

Demo tự tạo chuỗi này (xem `src/domain/emvqr.js`) và kiểm tra CRC16 bằng test. Hình QR trong cửa sổ quét là họa tiết minh họa, **cố ý không quét được** để không ai chuyển tiền nhầm.

## Luồng

![Sơ đồ 05. Luồng VietQR: tạo mã động, khách quét và xác nhận, NAPAS chuyển lệnh, rồi bù trừ cuối ngày.](../diagrams/05-vietqr-tuan-tu.svg)

1. Cửa hàng xin ngân hàng một **mã QR động** chứa sẵn số tiền và mã đơn.
2. Khách quét bằng app ngân hàng bất kỳ. App đọc chuỗi, hiện **tên người nhận và số tiền** để khách kiểm tra, rồi xác nhận bằng PIN hoặc sinh trắc học.
3. Ngân hàng của khách ghi nợ và gửi lệnh qua NAPAS. NAPAS định tuyến theo BIN tới ngân hàng của cửa hàng.
4. Ngân hàng của cửa hàng ghi có và gửi **thông báo biến động** cho cửa hàng. Cửa hàng đối chiếu số tiền và mã đơn rồi xác nhận đơn.
5. Cuối ngày các ngân hàng **bù trừ ròng** qua NAPAS và quyết toán số chênh lệch. Khách và cửa hàng đã thấy tiền từ lâu, nhưng giữa các ngân hàng thì quyết toán diễn ra sau.

## Điểm mạnh và điểm yếu

- **Mạnh:** nhanh (vài giây, cả ngày nghỉ), phí thấp, không cần thẻ quốc tế, phù hợp khách trong nước.
- **Yếu:** giao dịch không hoàn tác được, nên hoàn tiền là một khoản chuyển mới; không có cơ chế chargeback; rủi ro mã QR giả (khách phải kiểm tra tên người nhận); chỉ dùng được khi khách có tài khoản ngân hàng Việt Nam.

## Liên thông QR với nước ngoài

NAPAS đã kết nối thanh toán QR bán lẻ với Thái Lan (qua NITMX): khách Việt quét mã ThaiQR tại Thái Lan và du khách Thái quét VietQR tại Việt Nam. Việc thanh toán bù trừ giữa hai nước do hai ngân hàng quyết toán (VietinBank và Bangkok Bank) đảm nhiệm. NAPAS cũng đã thử nghiệm kết nối với Lào và công bố kế hoạch mở rộng sang Trung Quốc, Nhật Bản, Hàn Quốc. Đây là hướng đi cho thanh toán đa quốc gia **không qua mạng thẻ**: hai hệ thống nội địa nối trực tiếp với nhau, phí thấp hơn nhưng chỉ có giữa những cặp nước đã ký kết.

Nguồn tham khảo: [Viet Nam News](https://vietnamnews.vn/economy/914297/viet-nam-and-thailand-to-complete-qr-payment-in-retail-in-the-two-country.html), [Fintech Futures](https://www.fintechfutures.com/cross-border-payments/thailand-and-vietnam-launch-qr-code-cross-border-payments-link), [VnEconomy](https://vneconomy.vn/techconnect/vietnams-napas-to-expand-qr-payment-reach-to-china-japan-south-korea.htm).
