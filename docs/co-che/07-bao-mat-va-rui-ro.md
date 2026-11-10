# Bảo mật và rủi ro

Thanh toán điện tử an toàn không nhờ một lớp duy nhất mà nhờ **nhiều lớp chồng lên nhau**, mỗi lớp chặn một loại tấn công. Dưới đây là các lớp có mặt trong demo, theo thứ tự xuất hiện trong luồng thẻ.

| Lớp | Chặn cái gì | Xuất hiện ở bước nào trong demo |
|---|---|---|
| Giảm phạm vi PCI DSS (khung nhúng của PSP) | Cửa hàng làm lộ dữ liệu thẻ | "Gửi số thẻ thẳng tới PSP" |
| Token hóa | Dùng lại số thẻ bị lộ | "Trả về token thay cho số thẻ" |
| Idempotency key | Trừ tiền hai lần khi mạng lỗi và gửi lại | "Tạo thanh toán" |
| Chấm điểm rủi ro | Gian lận hiển nhiên, danh sách đen | "Chấm điểm rủi ro" |
| 3-D Secure | Kẻ gian có số thẻ nhưng không có điện thoại của chủ thẻ | "Thử thách: nhập OTP" |
| Liability shift | Chuyển trách nhiệm gian lận sang ngân hàng khi đã xác thực | "Xác thực thành công (ECI 05 + CAVV)" |
| Kiểm tra của ngân hàng phát hành | Thẻ khóa, hết hạn, vượt hạn mức | "Kiểm tra thẻ, hạn mức và số dư" |
| Webhook có chữ ký | Kẻ gian giả mạo thông báo "đã thanh toán" | "Webhook: payment.authorized" |

## PCI DSS và việc không chạm vào dữ liệu thẻ

PCI DSS là bộ tiêu chuẩn bảo mật bắt buộc với bất kỳ ai lưu, xử lý hoặc truyền dữ liệu thẻ. Càng ít dữ liệu thẻ đi qua hệ thống của cửa hàng, phạm vi tuân thủ càng nhỏ. Vì vậy các cổng thanh toán cung cấp **khung nhúng** (hosted fields hoặc iframe): ô nhập thẻ do PSP vẽ, số thẻ đi thẳng từ trình duyệt tới PSP, cửa hàng chỉ nhận token.

Điều cấm kỵ: lưu số thẻ đầy đủ hoặc CVC trong cơ sở dữ liệu, log hay email của cửa hàng. Demo này không bao giờ gửi dữ liệu thẻ đi đâu, kể cả khi bạn nhập thẻ thử.

## Idempotency: tránh trừ tiền hai lần

Mạng có thể lỗi sau khi PSP đã xử lý nhưng trước khi cửa hàng nhận được câu trả lời. Nếu cửa hàng thử lại, khách có thể bị trừ tiền hai lần. **Idempotency key** là một mã duy nhất cho mỗi yêu cầu: PSP thấy cùng mã thì trả lại kết quả cũ thay vì xử lý lại. Demo dùng mã đơn hàng làm idempotency key.

## Đừng tin trình duyệt

- **Số tiền** phải do server của cửa hàng tính từ giỏ hàng, không lấy từ yêu cầu gửi lên. Nếu không, khách có thể sửa số tiền trước khi gửi.
- **Kết quả thanh toán** phải dựa vào webhook đã xác minh chữ ký hoặc truy vấn lại PSP, không dựa vào việc trình duyệt quay về trang "thành công". Khách có thể tự gõ địa chỉ trang đó.
- **Khóa bí mật** (Client Secret, API key) chỉ nằm ở server.

## Chấm điểm rủi ro

PSP và ngân hàng cộng điểm theo các tín hiệu: nước phát hành thẻ khác nước giao hàng, giá trị đơn bất thường, nhiều lần thử liên tiếp, thiết bị lạ, thẻ nằm trong danh sách đen. Điểm thấp thì cho qua êm, trung bình thì hỏi thêm (OTP), cao thì chặn.

Đánh đổi luôn tồn tại: chặn quá tay làm mất đơn hợp lệ, hỏi OTP quá nhiều làm khách bỏ giỏ. Chặn quá ít thì tăng chargeback. Demo hiển thị điểm và từng tín hiệu cộng điểm ở bước "Chấm điểm rủi ro".

## Đối soát

Cuối ngày cửa hàng đối chiếu ba nguồn: đơn hàng trong hệ thống, báo cáo của PSP và sao kê ngân hàng. Hai loại lệch hay gặp: đơn "thành công" mà tiền không về (khách hủy, chargeback) và tiền về mà không có đơn (webhook bị lỡ). Mã đơn hàng trong nội dung chuyển khoản hoặc `reference_id` là chìa khóa để khớp.

## Demo này mô phỏng gì và bỏ qua gì

| Mô phỏng | Bỏ qua |
|---|---|
| Thứ tự thông điệp giữa các bên | Mạng thật, độ trễ thật, lỗi mạng |
| Máy trạng thái, mã phản hồi, xác thực | Hoàn tiền, void, chargeback trong giao diện |
| Cách chia phí (số minh họa) | Biểu phí thật và đàm phán phí |
| Xác thực OTP, đăng nhập, sinh trắc học | Mật mã thật (cryptogram, CAVV chỉ là chuỗi giả) |
| Quy đổi tiền tệ theo tỷ giá cố định | Tỷ giá thời gian thực, DCC |

Nếu muốn nối với cổng thanh toán thật, hãy dùng môi trường **sandbox** của PSP và thay phần `src/flows` bằng lời gọi API tương ứng. Phần giao diện và tài liệu vẫn dùng lại được.
