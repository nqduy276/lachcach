# Apple Pay, Google Pay và token hóa thẻ

Số thẻ (PAN) là thứ kẻ gian muốn nhất: ai có PAN cộng hạn dùng và CVC là có thể mua hàng online. Giải pháp của ngành là **không bao giờ đưa số thẻ thật đi nữa**, mà đưa một bản thay thế vô dụng với người ngoài. Đó là **token hóa mạng thẻ** (network tokenization), nền tảng của Apple Pay và Google Pay.

## Các khái niệm

| Khái niệm | Ý nghĩa |
|---|---|
| DPAN (Device PAN) | Số thẻ thay thế, chỉ dùng được trên một thiết bị cụ thể |
| Token Service Provider (TSP) | Dịch vụ của mạng thẻ cấp token và đổi ngược về PAN thật, ví dụ Visa Token Service, Mastercard MDES |
| Cryptogram | Chữ ký mật mã dùng một lần cho mỗi giao dịch, tạo bởi chip bảo mật trong thiết bị |
| CDCVM | Xác thực chủ thẻ ngay trên thiết bị (Face ID, vân tay, mã mở khóa) |

## Hai giai đoạn

**Giai đoạn 1: thêm thẻ vào ví (làm một lần).** Ví gửi thẻ tới TSP. Ngân hàng phát hành xác minh khách (thường bằng OTP hoặc xác nhận trong app) rồi duyệt. TSP cấp một DPAN cho thiết bị và lưu liên kết DPAN với thẻ thật. DPAN được cất trong phần cứng bảo mật của điện thoại.

**Giai đoạn 2: thanh toán.** Khách xác nhận bằng sinh trắc học. Chip bảo mật tạo một cryptogram một lần và gói cùng DPAN thành payment token. Website và PSP chỉ nhận gói này. Khi đến mạng thẻ, TSP đổi DPAN về PAN thật và kiểm tra cryptogram, rồi chuyển cho ngân hàng phát hành kèm thông tin "đã xác thực bằng thiết bị".

![Sơ đồ 04. Luồng Apple Pay / Google Pay: phần thêm thẻ vào ví đã diễn ra từ trước, phần còn lại giống thanh toán thẻ.](../diagrams/04-vi-dien-tu-tuan-tu.svg)

## Vì sao an toàn hơn

- **Không có số thẻ thật** trên website, trong PSP hay trong điện thoại. Lộ DPAN không giúp kẻ gian dùng ở thiết bị khác.
- **Cryptogram dùng một lần** nên chặn gói tin rồi phát lại sẽ bị từ chối.
- **Xác thực ngay trên thiết bị**, dữ liệu khuôn mặt hay vân tay không gửi đi đâu.
- **Token có vòng đời riêng:** ngân hàng có thể khóa riêng token của một thiết bị bị mất mà không cần phát hành lại thẻ.

## Ý nghĩa với người bán

- Ít gian lận hơn vì giao dịch đã được xác thực mạnh; ngân hàng phát hành thường duyệt dễ hơn giao dịch gõ tay số thẻ.
- Trải nghiệm nhanh: khách không phải nhập thẻ hay địa chỉ.
- Vẫn đi **trên đường ray thẻ**: phí, chargeback và thời gian quyết toán giống thẻ. Ví không phải một phương thức thanh toán độc lập như PayPal, mà là một cách an toàn hơn để dùng thẻ.

Mô hình token hóa này cũng được dùng ngoài ví. Nhiều cổng thanh toán lưu **network token** thay cho số thẻ khi khách chọn "lưu thẻ cho lần sau", nhờ đó token có thể được cập nhật tự động khi thẻ đổi số hay hết hạn.

## Điều demo đơn giản hóa

Sơ đồ gộp acquirer vào làn "Cổng thanh toán" cho gọn. Phần thêm thẻ vào ví được vẽ như một giai đoạn "đã làm từ trước" và chạy nhanh ở đầu luồng.
