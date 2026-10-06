# Workflow của từng phương thức thanh toán

> Tài liệu này được SINH TỰ ĐỘNG từ `src/flows/*` bằng `npm run diagrams`. Đừng sửa tay: hãy sửa luồng trong mã nguồn rồi chạy lại.

Mỗi bảng là một đường đi từ lúc khách bấm "Thanh toán" đến lúc tiền về tài khoản cửa hàng. Sơ đồ tuần tự tương ứng nằm trong `content/diagrams/`.

## Thanh toán bằng thẻ Visa / Mastercard

### Đường thành công (27 bước)

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Chuẩn bị và chống gian lận | Khách hàng → Website bán hàng | Bấm "Thanh toán" | Website tạo đơn hàng và xác định số tiền cần thu. Đến đây chưa có giao dịch thanh toán nào tồn tại. |  |
| 2 | Chuẩn bị và chống gian lận | Khách hàng → Cổng thanh toán | Gửi số thẻ thẳng tới PSP (khung nhúng) | Ô nhập thẻ thực ra là iframe do PSP cung cấp. Số thẻ đi từ trình duyệt thẳng tới PSP nên server của cửa hàng không bao giờ chạm vào dữ liệu thẻ. Nhờ vậy cửa hàng giảm được phạm vi tuân thủ PCI DSS. |  |
| 3 | Chuẩn bị và chống gian lận | Cổng thanh toán → Website bán hàng | Trả về token thay cho số thẻ | Token là mã tham chiếu vô nghĩa với người ngoài. Cửa hàng dùng token để yêu cầu thanh toán mà không cần biết số thẻ. |  |
| 4 | Chuẩn bị và chống gian lận | Website bán hàng → Cổng thanh toán | Tạo thanh toán (token, số tiền, idempotency key) | Idempotency key là mã duy nhất của đơn hàng. Nếu mạng lỗi và cửa hàng gửi lại, PSP nhận ra đây là cùng một yêu cầu và không trừ tiền hai lần. capture_method = manual nghĩa là chỉ ủy quyền trước, thu tiền sau khi giao hàng. | create |
| 5 | Chuẩn bị và chống gian lận | Cổng thanh toán (nội bộ) | Chấm điểm rủi ro | PSP cộng điểm từ các tín hiệu như nước phát hành thẻ, giá trị đơn và danh sách đen. Điểm quyết định ba hướng: xác thực ngầm, hỏi OTP hoặc chặn hẳn. |  |
| 6 | Xác thực 3-D Secure | Cổng thanh toán → Mạng thẻ | Gửi yêu cầu xác thực 3-D Secure (AReq) | PSP gửi cho Directory Server của mạng thẻ thông tin thiết bị, email, địa chỉ và số tiền. Directory Server định tuyến tới máy chủ xác thực (ACS) của đúng ngân hàng phát hành. |  |
| 7 | Xác thực 3-D Secure | Mạng thẻ → Ngân hàng phát hành | Chuyển tới ACS của ngân hàng phát hành | Mạng thẻ nhìn vào BIN (6 số đầu của thẻ) để biết ngân hàng nào phát hành thẻ này. |  |
| 8 | Xác thực 3-D Secure | Ngân hàng phát hành → Khách hàng | Yêu cầu thử thách: nhập OTP | ACS thấy giao dịch đáng ngờ nên yêu cầu khách chứng minh là chủ thẻ. Khung OTP do ngân hàng phát hành hiển thị, PSP và cửa hàng không thấy mã. | require_action |
| 9 | Xác thực 3-D Secure | Khách hàng → Ngân hàng phát hành | Khách nhập OTP | OTP đi thẳng từ trình duyệt của khách tới ACS của ngân hàng. |  |
| 10 | Xác thực 3-D Secure | Ngân hàng phát hành → Cổng thanh toán | Xác thực thành công (ECI 05 + CAVV) | CAVV là chữ ký mật mã của ngân hàng, chứng minh khách đã được xác thực. PSP sẽ gắn CAVV vào yêu cầu ủy quyền. |  |
| 11 | Ủy quyền (authorization) | Cổng thanh toán → Ngân hàng thanh toán | Yêu cầu ủy quyền kèm bằng chứng 3DS | PSP chuyển yêu cầu cho ngân hàng thanh toán (acquirer), nơi cửa hàng mở tài khoản merchant. CAVV đi kèm để ngân hàng phát hành biết khách đã được xác thực. |  |
| 12 | Ủy quyền (authorization) | Ngân hàng thanh toán → Mạng thẻ | Bản tin ISO 8583 (MTI 0100) | Mạng thẻ vẫn nói chuyện bằng chuẩn ISO 8583: mỗi trường dữ liệu là một "DE" (data element) có số hiệu cố định. MTI 0100 nghĩa là "yêu cầu ủy quyền". |  |
| 13 | Ủy quyền (authorization) | Mạng thẻ → Ngân hàng phát hành | Định tuyến theo BIN tới ngân hàng phát hành | Mạng thẻ không giữ tiền của ai. Việc của mạng là định tuyến bản tin tới đúng ngân hàng phát hành và sau này tính toán bù trừ giữa các ngân hàng. |  |
| 14 | Ủy quyền (authorization) | Ngân hàng phát hành (nội bộ) | Kiểm tra thẻ, hạn mức và số dư | Chỉ ngân hàng phát hành biết số dư và hạn mức của khách. Nếu đồng ý, họ tạo mã duyệt và giữ chỗ (hold) số tiền, nhưng chưa ghi nợ. |  |
| 15 | Ủy quyền (authorization) | Ngân hàng phát hành → Mạng thẻ | Chấp thuận: DE39 = 00 + mã duyệt | Mã duyệt (DE38) là bằng chứng ngân hàng đã đồng ý giữ chỗ tiền. Cửa hàng và PSP lưu lại để đối soát sau này. |  |
| 16 | Ủy quyền (authorization) | Mạng thẻ → Ngân hàng thanh toán | Chuyển kết quả chấp thuận |  |  |
| 17 | Ủy quyền (authorization) | Ngân hàng thanh toán → Cổng thanh toán | Chuyển kết quả chấp thuận |  |  |
| 18 | Ủy quyền (authorization) | Cổng thanh toán → Website bán hàng | Webhook: payment.authorized | Webhook là cách PSP gọi ngược về server của cửa hàng. Cửa hàng nên dựa vào webhook đã ký số để xác nhận đơn, không dựa vào việc trình duyệt của khách quay về đúng trang. | authorize |
| 19 | Ủy quyền (authorization) | Website bán hàng → Khách hàng | Hiện "Đặt hàng thành công" |  |  |
| 20 | Ghi nhận (capture) | Website bán hàng → Cổng thanh toán | Đã giao hàng: yêu cầu capture | Cửa hàng chỉ thu tiền khi đã giao hàng. Nếu hủy đơn, cửa hàng gọi "void" và khoản giữ chỗ được nhả ra. Khoản ủy quyền không giữ mãi được: thường hết hạn sau vài ngày đến khoảng một tuần, tùy mạng thẻ. | capture |
| 21 | Ghi nhận (capture) | Cổng thanh toán → Ngân hàng thanh toán | Đưa vào lô thu tiền cuối ngày | Capture không chuyển tiền ngay. Giao dịch chỉ được xếp vào lô (batch) để gửi đi clearing. |  |
| 22 | Clearing và settlement | Ngân hàng thanh toán → Mạng thẻ | Clearing: gửi lô giao dịch đã capture | Clearing là bước đối chiếu: acquirer báo cho mạng thẻ những giao dịch đã capture. Chưa có tiền nào di chuyển. |  |
| 23 | Clearing và settlement | Mạng thẻ → Ngân hàng phát hành | Clearing: chuyển giao dịch, tính interchange | Interchange là phí ngân hàng phát hành giữ lại khỏi số tiền trả cho acquirer. Đây là khoản phí lớn nhất trong chuỗi, và là nguồn thu chính của ngân hàng phát hành thẻ. |  |
| 24 | Clearing và settlement | Ngân hàng phát hành → Mạng thẻ | Settlement: issuer trả tiền, đã trừ interchange | Đây mới là lúc tiền thật di chuyển: ngân hàng phát hành ghi nợ khách (khoản giữ chỗ trở thành khoản chi tiêu) và trả tiền qua mạng thẻ. |  |
| 25 | Clearing và settlement | Mạng thẻ → Ngân hàng thanh toán | Settlement: chuyển tiền, đã trừ phí mạng thẻ |  |  |
| 26 | Clearing và settlement | Ngân hàng thanh toán → Cổng thanh toán | Quy đổi USD sang VND, chuyển tiền cho PSP | Khách trả bằng ngoại tệ nhưng cửa hàng nhận VND nên acquirer hoặc PSP quy đổi ở khâu này. Chênh lệch giữa tỷ giá họ áp dụng và tỷ giá gốc là một khoản phí ẩn. |  |
| 27 | Clearing và settlement | Cổng thanh toán → Website bán hàng | Payout: tiền về tài khoản cửa hàng, đã trừ phí | PSP giữ phần phí của mình và chuyển phần còn lại cho cửa hàng. Toàn bộ chuỗi từ capture đến payout thường mất 1 đến 3 ngày làm việc. | settle |

### Nhánh khác: Rủi ro thấp: xác thực ngầm (frictionless)

Trạng thái cuối: **Đã quyết toán**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Xác thực 3-D Secure | Ngân hàng phát hành → Cổng thanh toán | Xác thực ngầm thành công (ECI 05) | ACS tự đánh giá rủi ro từ dữ liệu thiết bị và lịch sử giao dịch rồi duyệt mà không hỏi khách. Kết quả gồm CAVV (bằng chứng đã xác thực) và ECI 05. Với giao dịch này, trách nhiệm về gian lận chuyển sang ngân hàng phát hành (liability shift). |  |

### Nhánh khác: Khách nhập sai OTP

Trạng thái cuối: **Thất bại**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Xác thực 3-D Secure | Ngân hàng phát hành → Cổng thanh toán | Xác thực thất bại (transStatus N) | Khách không chứng minh được là chủ thẻ. Giao dịch dừng ở đây: chưa có yêu cầu ủy quyền nào gửi tới ngân hàng nên không có khoản giữ chỗ hay phí nào phát sinh. | fail |
| 2 | Xác thực 3-D Secure | Cổng thanh toán → Website bán hàng | Webhook: thanh toán thất bại (authentication_failed) |  |  |
| 3 | Xác thực 3-D Secure | Website bán hàng → Khách hàng | Báo lỗi xác thực, mời thử lại |  |  |

### Nhánh khác: Ngân hàng từ chối (không đủ số dư)

Trạng thái cuối: **Thất bại**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Xác thực 3-D Secure | Ngân hàng phát hành → Cổng thanh toán | Xác thực ngầm thành công (ECI 05) | ACS tự đánh giá rủi ro từ dữ liệu thiết bị và lịch sử giao dịch rồi duyệt mà không hỏi khách. Kết quả gồm CAVV (bằng chứng đã xác thực) và ECI 05. Với giao dịch này, trách nhiệm về gian lận chuyển sang ngân hàng phát hành (liability shift). |  |
| 2 | Ủy quyền (authorization) | Ngân hàng phát hành → Mạng thẻ | Từ chối: DE39 = 51 (không đủ tiền) | DE39 là mã phản hồi. 00 là chấp thuận; 51 không đủ tiền; 05 từ chối chung; 54 thẻ hết hạn; 14 số thẻ sai; 91 ngân hàng không phản hồi. |  |
| 3 | Ủy quyền (authorization) | Mạng thẻ → Ngân hàng thanh toán | Chuyển kết quả từ chối |  |  |
| 4 | Ủy quyền (authorization) | Ngân hàng thanh toán → Cổng thanh toán | Chuyển kết quả từ chối |  |  |
| 5 | Ủy quyền (authorization) | Cổng thanh toán → Website bán hàng | Webhook: thanh toán thất bại (card_declined) | PSP dịch mã ngân hàng thành mã lỗi dễ đọc. Mã "không đủ tiền" là lỗi có thể thử lại bằng thẻ khác, khác với "thẻ bị đánh cắp" cần dừng hẳn. | fail |
| 6 | Ủy quyền (authorization) | Website bán hàng → Khách hàng | Báo lỗi: không đủ số dư, mời dùng thẻ khác |  |  |

### Nhánh khác: PSP chặn vì nghi gian lận

Trạng thái cuối: **Thất bại**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Chuẩn bị và chống gian lận | Cổng thanh toán → Website bán hàng | Chặn giao dịch: rủi ro cao | Bị chặn ngay tại PSP nên không có yêu cầu nào đi tới ngân hàng phát hành. Cửa hàng không mất phí ủy quyền và thẻ của khách không bị ghi nhận thêm một lần từ chối. | fail |
| 2 | Chuẩn bị và chống gian lận | Website bán hàng → Khách hàng | Báo lỗi: thanh toán không thể hoàn tất | Thông báo cho khách nên chung chung. Nói rõ "bị chặn vì nghi gian lận" sẽ giúp kẻ gian dò ra quy tắc. |  |

## Thanh toán bằng Apple Pay / Google Pay

### Đường thành công (23 bước)

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Đã làm từ trước: thêm thẻ vào ví | Ví trên điện thoại → Mạng thẻ | Xin cấp token cho thẻ (provisioning) | Khi khách thêm thẻ vào ví, ví gửi thẻ tới dịch vụ token của mạng thẻ. Bước này diễn ra một lần từ trước, không xảy ra lúc thanh toán. |  |
| 2 | Đã làm từ trước: thêm thẻ vào ví | Mạng thẻ → Ngân hàng phát hành | Ngân hàng xác minh khách và duyệt gắn thẻ | Ngân hàng phát hành quyết định có cho gắn thẻ vào thiết bị này không, thường bằng OTP hoặc xác nhận trong app ngân hàng. |  |
| 3 | Đã làm từ trước: thêm thẻ vào ví | Mạng thẻ → Ví trên điện thoại | Cấp DPAN: số thẻ thay thế riêng cho thiết bị | DPAN (Device PAN) trông như số thẻ nhưng chỉ dùng được trên đúng thiết bị này, nên có bị lộ cũng không dùng được ở nơi khác. Số thẻ thật không nằm trong điện thoại. |  |
| 4 | Mở bảng thanh toán | Khách hàng → Website bán hàng | Bấm nút Apple Pay / Google Pay | Website chỉ cần hiện nút của ví. Khách không phải gõ số thẻ hay địa chỉ: ví điền sẵn. | create |
| 5 | Mở bảng thanh toán | Website bán hàng → Ví trên điện thoại | Mở bảng thanh toán của ví | Website gọi Payment Request API của trình duyệt. Bảng thanh toán do hệ điều hành vẽ, không phải trang web, nên trang web không đọc được gì trong đó. |  |
| 6 | Xác thực sinh trắc học | Khách hàng → Ví trên điện thoại | Xác nhận bằng Face ID hoặc vân tay | Sinh trắc học được kiểm tra ngay trong điện thoại. Dữ liệu khuôn mặt hay vân tay không rời khỏi thiết bị, chỉ có kết quả "đúng chủ máy" được dùng để mở khóa Secure Element. | require_action |
| 7 | Xác thực sinh trắc học | Ví trên điện thoại (nội bộ) | Secure Element tạo cryptogram dùng một lần | Cryptogram là chữ ký mật mã của chip trong điện thoại, gắn với số tiền và bộ đếm giao dịch. Kẻ gian chặn được gói này cũng không phát lại được vì mỗi cryptogram chỉ dùng một lần. |  |
| 8 | Xác thực sinh trắc học | Ví trên điện thoại → Website bán hàng | Trả về payment token (DPAN + cryptogram) | Trang web nhận một gói đã mã hóa, không phải số thẻ thật. Cửa hàng và PSP không bao giờ thấy thẻ của khách. |  |
| 9 | Xác thực sinh trắc học | Website bán hàng → Cổng thanh toán | Gửi payment token tới PSP |  |  |
| 10 | Ủy quyền bằng token | Cổng thanh toán → Mạng thẻ | Ủy quyền bằng DPAN + cryptogram (qua acquirer) | Acquirer được gộp vào làn PSP cho gọn. Đường đi sau đó giống hệt thanh toán bằng thẻ. |  |
| 11 | Ủy quyền bằng token | Mạng thẻ (nội bộ) | Dịch vụ token đổi DPAN thành số thẻ thật | Chỉ mạng thẻ (và ngân hàng phát hành) biết DPAN tương ứng với thẻ nào. Mạng thẻ cũng kiểm tra cryptogram có hợp lệ và DPAN có đúng thiết bị đã đăng ký không. |  |
| 12 | Ủy quyền bằng token | Mạng thẻ → Ngân hàng phát hành | Chuyển số thẻ thật + cờ "đã xác thực sinh trắc học" | Ngân hàng phát hành thấy giao dịch đã được xác thực mạnh bằng thiết bị nên thường duyệt dễ hơn giao dịch gõ tay số thẻ. |  |
| 13 | Ủy quyền bằng token | Ngân hàng phát hành (nội bộ) | Kiểm tra hạn mức và số dư |  |  |
| 14 | Ủy quyền bằng token | Ngân hàng phát hành → Mạng thẻ | Chấp thuận: DE39 = 00 + mã duyệt |  |  |
| 15 | Ủy quyền bằng token | Mạng thẻ → Cổng thanh toán | Chuyển kết quả chấp thuận |  |  |
| 16 | Ủy quyền bằng token | Cổng thanh toán → Website bán hàng | Webhook: payment.authorized |  | authorize |
| 17 | Ủy quyền bằng token | Website bán hàng → Khách hàng | Hiện "Đặt hàng thành công" |  |  |
| 18 | Ghi nhận (capture) | Website bán hàng → Cổng thanh toán | Đã giao hàng: yêu cầu capture |  | capture |
| 19 | Clearing và settlement | Cổng thanh toán → Mạng thẻ | Clearing: gửi lô giao dịch đã capture | Từ đây mọi thứ giống thẻ: clearing, tính interchange, rồi settlement cuối ngày. |  |
| 20 | Clearing và settlement | Mạng thẻ → Ngân hàng phát hành | Clearing: chuyển giao dịch, tính interchange |  |  |
| 21 | Clearing và settlement | Ngân hàng phát hành → Mạng thẻ | Settlement: issuer trả tiền, đã trừ interchange |  |  |
| 22 | Clearing và settlement | Mạng thẻ → Cổng thanh toán | Settlement: chuyển tiền, đã trừ phí mạng thẻ |  |  |
| 23 | Clearing và settlement | Cổng thanh toán → Website bán hàng | Payout: tiền về tài khoản cửa hàng, đã trừ phí | Ví không thêm phí cho cửa hàng: Apple Pay và Google Pay đi trên đường ray thẻ. Khoản phí họ thu (nếu có) nằm ở phía ngân hàng phát hành. | settle |

### Nhánh khác: Khách hủy trên bảng thanh toán

Trạng thái cuối: **Đã hủy**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Xác thực sinh trắc học | Ví trên điện thoại → Website bán hàng | Khách hủy trên bảng thanh toán | Hủy ở đây không tạo giao dịch nào gửi tới ngân hàng. | cancel |
| 2 | Xác thực sinh trắc học | Website bán hàng → Khách hàng | Quay lại giỏ hàng |  |  |

### Nhánh khác: Thẻ trong ví bị từ chối (không đủ số dư)

Trạng thái cuối: **Thất bại**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Ủy quyền bằng token | Ngân hàng phát hành → Mạng thẻ | Từ chối: DE39 = 51 (không đủ tiền) |  |  |
| 2 | Ủy quyền bằng token | Mạng thẻ → Cổng thanh toán | Chuyển kết quả từ chối |  |  |
| 3 | Ủy quyền bằng token | Cổng thanh toán → Website bán hàng | Webhook: thanh toán thất bại (card_declined) |  | fail |
| 4 | Ủy quyền bằng token | Website bán hàng → Khách hàng | Báo lỗi: thẻ trong ví bị từ chối |  |  |

## Thanh toán bằng PayPal

### Đường thành công (16 bước)

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Tạo đơn trên PayPal | Khách hàng → Website bán hàng | Bấm "Thanh toán bằng PayPal" | Website tạo đơn hàng của mình. Chưa có thông tin thanh toán nào được thu thập. |  |
| 2 | Tạo đơn trên PayPal | Website bán hàng → PayPal | Tạo đơn trên PayPal (POST /v2/checkout/orders) | Server của cửa hàng gọi API PayPal bằng Client ID và Secret (không bao giờ đặt ở trình duyệt). intent = CAPTURE nghĩa là thu tiền ngay sau khi khách đồng ý. | create |
| 3 | Tạo đơn trên PayPal | PayPal → Website bán hàng | Trả về order id và link phê duyệt |  |  |
| 4 | Tạo đơn trên PayPal | Website bán hàng → Khách hàng | Mở cửa sổ PayPal cho khách | Khách rời website của cửa hàng để đăng nhập trên paypal.com. Mật khẩu và nguồn tiền chỉ nằm ở PayPal, cửa hàng không bao giờ thấy. |  |
| 5 | Khách phê duyệt | Khách hàng → PayPal | Đăng nhập PayPal và chọn nguồn tiền | PayPal xác thực khách bằng mật khẩu hoặc passkey, thêm 2FA nếu thấy bất thường. Khách chọn nguồn tiền: số dư PayPal, tài khoản ngân hàng hoặc thẻ đã lưu. | require_action |
| 6 | Khách phê duyệt | PayPal → Website bán hàng | Quay về cửa hàng kèm token và PayerID | Khách đã đồng ý, đơn chuyển sang APPROVED. Quay về trang của cửa hàng chưa có nghĩa là có tiền: cửa hàng phải gọi capture. | authorize |
| 7 | Thu tiền (capture) | Website bán hàng → PayPal | Capture đơn (POST …/capture) | Đơn đã được phê duyệt mà không capture thì sẽ hết hạn và không thu được tiền. Capture là lệnh thu tiền thật. | capture |
| 8 | Thu tiền (capture) | PayPal → Nguồn tiền | Trừ tiền từ nguồn tiền khách đã chọn | Nếu nguồn tiền là số dư PayPal thì việc trừ tiền chỉ là ghi sổ nội bộ. Nếu là tài khoản ngân hàng hay thẻ, PayPal phải đi qua đường ray tương ứng (chuyển khoản hoặc mạng thẻ). |  |
| 9 | Thu tiền (capture) | Nguồn tiền → PayPal | Nguồn tiền xác nhận |  |  |
| 10 | Thu tiền (capture) | PayPal (nội bộ) | Ghi sổ nội bộ: cộng số dư cho cửa hàng, trừ phí | Đây là điểm cốt lõi của mô hình ví: khách và cửa hàng cùng có tài khoản trong sổ của PayPal, nên chuyển tiền giữa hai bên là một dòng ghi sổ, tức thì, không cần chờ ngân hàng. |  |
| 11 | Thu tiền (capture) | PayPal → Website bán hàng | Trả về COMPLETED + webhook PAYMENT.CAPTURE.COMPLETED | Cửa hàng cũng nên kiểm tra chữ ký webhook trước khi tin vào nội dung. |  |
| 12 | Thu tiền (capture) | Website bán hàng → Khách hàng | Hiện "Đặt hàng thành công" |  |  |
| 13 | Rút tiền về ngân hàng | Website bán hàng → PayPal | Cửa hàng yêu cầu rút tiền về ngân hàng | Số tiền trong số dư PayPal chưa phải tiền trong ngân hàng. Cửa hàng rút thủ công hoặc đặt lịch rút tự động. |  |
| 14 | Rút tiền về ngân hàng | PayPal (nội bộ) | Quy đổi USD sang VND | PayPal quy đổi ở khâu rút tiền và áp tỷ giá kém hơn tỷ giá gốc một khoản. Đây là khoản phí ẩn mà người bán hay bỏ sót khi so sánh phí. |  |
| 15 | Rút tiền về ngân hàng | PayPal → Ngân hàng của cửa hàng | Chuyển khoản tới ngân hàng của cửa hàng |  |  |
| 16 | Rút tiền về ngân hàng | Ngân hàng của cửa hàng → Website bán hàng | Ngân hàng ghi có vào tài khoản cửa hàng | Đến đây tiền mới thật sự vào hệ thống ngân hàng. Tổng phí gồm phí giao dịch PayPal và phí quy đổi (nếu có). | settle |

### Nhánh khác: Khách hủy ở PayPal

Trạng thái cuối: **Đã hủy**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Khách phê duyệt | PayPal → Website bán hàng | Khách hủy: quay về cancel_url | Khách đóng cửa sổ hoặc bấm "Hủy và quay lại cửa hàng". Đơn trên PayPal không có tiền nào di chuyển và sẽ tự hết hạn. | cancel |
| 2 | Khách phê duyệt | Website bán hàng → Khách hàng | Báo: thanh toán đã hủy, giỏ hàng còn nguyên |  |  |

## Thanh toán bằng VietQR (chuyển khoản nhanh)

### Đường thành công (15 bước)

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Tạo mã QR động | Khách hàng → Website bán hàng | Chọn thanh toán VietQR | Khách chọn chuyển khoản. Cửa hàng cần một mã QR gắn với đúng số tiền và đúng mã đơn để tự động đối soát. |  |
| 2 | Tạo mã QR động | Website bán hàng → Ngân hàng của cửa hàng | Xin mã QR động (số tiền + mã đơn) | Mã QR động chứa sẵn số tiền và nội dung chuyển khoản, nên khách không gõ sai và cửa hàng biết khoản tiền nào ứng với đơn nào. | create |
| 3 | Tạo mã QR động | Ngân hàng của cửa hàng → Website bán hàng | Trả về chuỗi QR theo chuẩn EMVCo | Mã QR chỉ là một chuỗi văn bản dạng TLV (Tag-Length-Value). AID A000000727 là mã của NAPAS, tag 38 chứa ngân hàng và tài khoản nhận, tag 54 là số tiền, tag 62 là nội dung, 4 ký tự cuối là CRC để phát hiện quét lỗi. |  |
| 4 | Tạo mã QR động | Website bán hàng → Khách hàng | Hiển thị mã QR trên trang thanh toán |  |  |
| 5 | Khách quét và chuyển tiền | Khách hàng → Ngân hàng của khách | Quét mã bằng app ngân hàng của khách | Khách dùng app của bất kỳ ngân hàng nào tham gia NAPAS. Cửa hàng không cần biết khách dùng ngân hàng nào. | require_action |
| 6 | Khách quét và chuyển tiền | Ngân hàng của khách (nội bộ) | Đọc QR, hiện người nhận và số tiền, khách xác nhận | App ngân hàng đọc chuỗi QR và hiển thị tên người nhận để khách kiểm tra. Khách xác nhận bằng PIN hoặc sinh trắc học: đây là bước xác thực mạnh của giao dịch. |  |
| 7 | Khách quét và chuyển tiền | Ngân hàng của khách → NAPAS | Lệnh chuyển nhanh 24/7 (NAPAS 247) | Ngân hàng của khách ghi nợ tài khoản khách rồi gửi lệnh chuyển cho NAPAS, đơn vị chuyển mạch liên ngân hàng. |  |
| 8 | Khách quét và chuyển tiền | NAPAS → Ngân hàng của cửa hàng | Định tuyến tới ngân hàng thụ hưởng theo BIN trong QR |  |  |
| 9 | Khách quét và chuyển tiền | Ngân hàng của cửa hàng → NAPAS | Ghi có tài khoản cửa hàng, báo thành công |  |  |
| 10 | Khách quét và chuyển tiền | NAPAS → Ngân hàng của khách | Xác nhận thành công về ngân hàng của khách |  |  |
| 11 | Khách quét và chuyển tiền | Ngân hàng của cửa hàng → Website bán hàng | Thông báo biến động: đã nhận đủ tiền cho mã đơn | Tiền đã nằm trong tài khoản cửa hàng. Cửa hàng đối chiếu số tiền và nội dung chuyển khoản với mã đơn rồi xác nhận đơn. Giao dịch không hoàn tác được, vì vậy hoàn tiền là một khoản chuyển mới. | capture |
| 12 | Khách quét và chuyển tiền | Website bán hàng → Khách hàng | Hiện "Đặt hàng thành công" |  |  |
| 13 | Bù trừ liên ngân hàng | NAPAS → Ngân hàng của khách | Gửi bảng bù trừ ròng cuối ngày | Khách và cửa hàng đã thấy tiền ngay, nhưng giữa các ngân hàng thì NAPAS gom mọi giao dịch trong ngày, bù trừ qua lại và chỉ chuyển phần chênh lệch (net). |  |
| 14 | Bù trừ liên ngân hàng | NAPAS → Ngân hàng của cửa hàng | Gửi bảng bù trừ ròng cuối ngày |  |  |
| 15 | Bù trừ liên ngân hàng | Ngân hàng của cửa hàng → Website bán hàng | Quyết toán xong, ngân hàng trừ phí dịch vụ | Các ngân hàng quyết toán số dư ròng qua tài khoản ở Ngân hàng Nhà nước. Cửa hàng thấy phí dịch vụ được trừ vào sao kê. | settle |

### Nhánh khác: Mã QR hết hạn, khách không trả

Trạng thái cuối: **Đã hủy**. Các bước khác với đường thành công:

| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |
|---|---|---|---|---|---|
| 1 | Khách quét và chuyển tiền | Ngân hàng của cửa hàng → Website bán hàng | Mã QR hết hạn, không có tiền về | Không ai chuyển tiền trong 15 phút nên mã hết hạn. Khác thẻ, ở đây không có khoản giữ chỗ nào cần nhả. | cancel |
| 2 | Khách quét và chuyển tiền | Website bán hàng → Khách hàng | Báo: mã QR hết hạn, tạo mã mới |  |  |
