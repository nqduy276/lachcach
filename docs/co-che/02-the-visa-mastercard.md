# Thẻ Visa và Mastercard

Visa và Mastercard không phát hành thẻ và không giữ tiền của ai. Họ vận hành **mạng**: một bộ quy tắc, một mạng máy chủ và một hệ thống bù trừ để hàng nghìn ngân hàng trên thế giới có thể nói chuyện với nhau. Vì có nhiều ngân hàng phát hành và nhiều ngân hàng thanh toán khác nhau, mô hình này gọi là **mô hình bốn bên**.

## Mô hình bốn bên

- **Chủ thẻ** giữ thẻ do **ngân hàng phát hành (issuer)** cấp.
- **Merchant** nhận thanh toán qua **ngân hàng thanh toán (acquirer)**.
- **Mạng thẻ** nối issuer và acquirer, định tuyến thông điệp và bù trừ.
- Ở giữa merchant và acquirer thường có **cổng thanh toán (PSP)** lo phần kỹ thuật và bảo mật.

Khác với mô hình ba bên (American Express, Discover, hay PayPal), nơi cùng một tổ chức vừa phát hành thẻ vừa nhận thanh toán, mô hình bốn bên cần một thỏa thuận chia phí giữa các ngân hàng. Đó chính là **interchange**.

## Số thẻ nói lên điều gì

- **PAN** là số thẻ 13 đến 19 chữ số. 6 đến 8 chữ số đầu là **BIN**, cho biết mạng thẻ và ngân hàng phát hành. Số đầu `4` là Visa, `51` đến `55` hoặc `2221` đến `2720` là Mastercard.
- Chữ số cuối là **số kiểm tra Luhn**, giúp phát hiện gõ sai trước khi gửi đi. Demo kiểm tra Luhn ngay trong trình duyệt.
- **CVC** in trên thẻ không được lưu sau khi xử lý xong, theo quy định PCI DSS.

## Ủy quyền (authorization)

Sau khi khách nhập thẻ, cổng thanh toán gửi yêu cầu ủy quyền qua acquirer và mạng thẻ tới issuer. Bản tin dùng chuẩn **ISO 8583**: mỗi trường là một "data element" (DE) có số hiệu cố định.

| Trường | Ý nghĩa | Ví dụ trong demo |
|---|---|---|
| MTI | Loại bản tin: `0100` yêu cầu ủy quyền, `0110` phản hồi | `0100` |
| DE2 | Số thẻ (PAN) | `4242 •••• •••• 4242` |
| DE4 | Số tiền, 12 chữ số, tính theo đơn vị nhỏ nhất | `000000002717` |
| DE11 | Số theo dõi hệ thống (STAN) | `483920` |
| DE18 | Mã ngành hàng của merchant (MCC) | `5499` |
| DE38 | Mã duyệt nếu được chấp thuận | `RDDF0A` |
| DE39 | Mã phản hồi: `00` là chấp thuận | `00` |
| DE49 | Mã tiền tệ ISO 4217 dạng số | `840` (USD) |

![Sơ đồ 02. Luồng thanh toán thẻ đầy đủ: chuẩn bị, 3-D Secure, ủy quyền, capture, clearing và settlement. Sinh từ chính luồng chạy trong demo.](../diagrams/02-the-tuan-tu.svg)

### Mã phản hồi và cách cửa hàng nên xử lý

Không phải mọi lần từ chối đều giống nhau. Từ chối "mềm" (soft decline) có thể thử lại, từ chối "cứng" (hard decline) thì phải dừng.

![Sơ đồ 08. Cách xử lý theo mã phản hồi DE39.](../diagrams/08-ma-phan-hoi-tu-choi.svg)

## Xác thực 3-D Secure 2

3-D Secure (3DS) là lớp xác thực do **ngân hàng phát hành** thực hiện, thường thấy dưới dạng OTP hoặc xác nhận trong app ngân hàng. Phiên bản 2 gửi nhiều dữ liệu ngữ cảnh (thiết bị, địa chỉ, lịch sử) để ngân hàng quyết định:

- **Xác thực ngầm (frictionless):** rủi ro thấp, duyệt luôn, khách không phải làm gì.
- **Thử thách (challenge):** đáng ngờ, yêu cầu OTP hoặc sinh trắc học.

Nếu xác thực thành công, kết quả gồm **CAVV** (chữ ký mật mã của ngân hàng) và **ECI** (chỉ báo thương mại điện tử). Khi đó xảy ra **liability shift**: nếu sau này giao dịch bị khiếu nại vì gian lận, trách nhiệm chuyển từ merchant sang ngân hàng phát hành. Đây là động lực kinh tế chính để cửa hàng bật 3DS.

Ở Liên minh châu Âu, quy định PSD2 bắt buộc **xác thực khách hàng mạnh (SCA)** cho phần lớn thanh toán điện tử, nên 3DS là gần như không thể bỏ qua với khách ở đó.

![Sơ đồ 07. Quyết định xác thực: chặn, xác thực ngầm hay thử thách OTP.](../diagrams/07-quyet-dinh-3ds.svg)

> **Trong demo:** điểm rủi ro thấp đi đường xác thực ngầm, điểm trung bình đi đường OTP, điểm cao bị chặn tại PSP. Ngoài đời, quyết định "ngầm hay OTP" thuộc về ngân hàng phát hành. Demo gom lại để bạn thấy được cả hai nhánh.

## Capture, clearing và settlement

Ủy quyền chỉ giữ chỗ tiền. Để tiền thật sự di chuyển:

1. **Capture:** cửa hàng yêu cầu thu tiền, thường khi đã giao hàng.
2. **Clearing:** acquirer gửi lô giao dịch đã capture cho mạng thẻ. Mạng thẻ chuyển cho issuer và tính các khoản phí.
3. **Settlement:** issuer trả tiền (đã trừ phí của mình) qua mạng thẻ cho acquirer. Acquirer trừ phí của mình rồi chuyển cho PSP, PSP trừ phí rồi trả cửa hàng.

Khoản giữ chỗ từ bước ủy quyền không kéo dài mãi: thường hết hạn sau vài ngày đến khoảng một tuần, nên cửa hàng phải capture kịp hoặc hủy (void).

![Sơ đồ 09. Dòng tiền và phí khi quyết toán một giao dịch thẻ quốc tế. Số liệu là ví dụ minh họa.](../diagrams/09-dong-tien-va-phi.svg)

## Phí: ai lấy bao nhiêu

Cửa hàng không nhìn thấy từng khoản phí riêng lẻ mà thường trả một mức tổng gọi là **MDR** (merchant discount rate). Bên trong gồm:

| Khoản | Trả cho | Ghi chú |
|---|---|---|
| Interchange | Ngân hàng phát hành | Khoản lớn nhất. Thẻ quốc tế và thẻ cao cấp thường cao hơn |
| Phí mạng thẻ (scheme fee) | Visa, Mastercard | Có thêm phụ phí khi giao dịch xuyên biên giới |
| Phí acquirer và PSP | Ngân hàng thanh toán và cổng thanh toán | Phần lãi của họ, thường có thêm phí cố định trên mỗi giao dịch |

Mức phí khác nhau theo khu vực vì quy định khác nhau. Ví dụ ở Liên minh châu Âu, Quy định Interchange Fee Regulation giới hạn interchange của thẻ tiêu dùng ở mức 0,2% cho thẻ ghi nợ và 0,3% cho thẻ tín dụng. Các nước khác thường không có trần cứng như vậy.

> Các tỷ lệ phí trong demo là **số minh họa** để bạn thấy cách chia phí, không phải báo giá thật.

## Chargeback

Nếu khách khiếu nại một khoản thu (không nhận hàng, gian lận, bị tính hai lần), ngân hàng phát hành có thể **đòi lại tiền** qua mạng thẻ: issuer gửi khiếu nại, mạng thẻ chuyển tới acquirer, acquirer trừ tiền của merchant. Merchant có thể phản biện bằng bằng chứng giao hàng. Thời hạn khiếu nại thường khoảng 120 ngày, tùy lý do và mạng thẻ.

Chargeback là lý do thẻ vừa thuận tiện cho người mua vừa rủi ro hơn cho người bán so với chuyển khoản. Nó cũng giải thích vì sao PSP thu thêm phí cho mỗi tranh chấp và theo dõi tỷ lệ chargeback của cửa hàng.

## Demo này đơn giản hóa điều gì

- Một acquirer, một issuer, không có bù trừ nhiều bên.
- Bản tin ISO 8583 chỉ hiển thị vài trường quan trọng.
- Quyết định 3DS do PSP mô phỏng thay ngân hàng phát hành.
- Không có hoàn tiền, void hay chargeback trong giao diện, dù đã được giải thích ở trên.
