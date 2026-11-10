# Shared

Mã thuần dùng chung cho trình duyệt **và** Node: không đụng DOM, không đụng cơ sở dữ liệu, không import lớp nào khác (`tests/architecture.test.js` canh giữ). Nhờ vậy cùng một hàm tính tiền, tính phí hay xếp hạng chạy ở cả giao diện lẫn máy chủ và không bao giờ lệch nhau.

```
domain/      thanh toán: máy trạng thái, phí, rủi ro, kiểm tra thẻ, tiền tệ, mã QR, mã định danh
flows/       mỗi phương thức thanh toán một luồng: build(ctx) trả về danh sách bước
engine/      Player: phát luồng từng bước, dừng ở các cổng khách phải thao tác
data/        danh mục sản phẩm, vị và cách pha, quốc gia, biểu phí, phương thức, thẻ thử
commerce/    tính giá giỏ hàng (pricing), gợi ý theo gu (recommend), phân tích bán hàng (analytics), tên sự kiện (events)
text/        che thông tin liên lạc trong văn bản (privacy)
```

Từ bất kỳ lớp nào, import qua bí danh: `import { priceCart } from '#shared/commerce/pricing.js'`.
