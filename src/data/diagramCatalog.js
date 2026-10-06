// Danh mục sơ đồ hiển thị ở trang "Sơ đồ". `id` trùng tên file trong content/diagrams.
// `generated: true` nghĩa là sơ đồ được sinh từ mã nguồn bằng `npm run diagrams`.

export const DIAGRAMS = [
  {
    id: '01-he-sinh-thai-the',
    title: 'Hệ sinh thái thanh toán thẻ',
    kind: 'Sơ đồ khối',
    about: 'Sáu bên tham gia và hai pha: ủy quyền chỉ có thông điệp, quyết toán mới có tiền thật.',
  },
  {
    id: '02-the-tuan-tu',
    title: 'Luồng thanh toán thẻ Visa / Mastercard',
    kind: 'Sơ đồ tuần tự',
    about: 'Từ lúc khách bấm Thanh toán đến lúc tiền về cửa hàng: 3-D Secure, ủy quyền, capture, clearing và settlement.',
    generated: true,
  },
  {
    id: '03-paypal-tuan-tu',
    title: 'Luồng PayPal Checkout',
    kind: 'Sơ đồ tuần tự',
    about: 'Tạo đơn, khách phê duyệt trên paypal.com, capture và ghi sổ nội bộ, rút tiền về ngân hàng.',
    generated: true,
  },
  {
    id: '04-vi-dien-tu-tuan-tu',
    title: 'Luồng Apple Pay / Google Pay',
    kind: 'Sơ đồ tuần tự',
    about: 'Thêm thẻ vào ví để lấy DPAN, xác thực sinh trắc học, cryptogram một lần, rồi ủy quyền qua đường ray thẻ.',
    generated: true,
  },
  {
    id: '05-vietqr-tuan-tu',
    title: 'Luồng VietQR qua NAPAS',
    kind: 'Sơ đồ tuần tự',
    about: 'Mã QR động, khách quét và xác nhận, NAPAS chuyển lệnh liên ngân hàng, bù trừ ròng cuối ngày.',
    generated: true,
  },
  {
    id: '06-may-trang-thai',
    title: 'Máy trạng thái của giao dịch',
    kind: 'Sơ đồ trạng thái',
    about: 'Các trạng thái và sự kiện hợp lệ. Mọi phương thức trong demo đều chạy trên cùng một máy trạng thái này.',
    generated: true,
  },
  {
    id: '07-quyet-dinh-3ds',
    title: 'Quyết định xác thực 3-D Secure',
    kind: 'Lưu đồ quyết định',
    about: 'Chặn, xác thực ngầm hay thử thách OTP, và vì sao liability shift quan trọng với người bán.',
  },
  {
    id: '08-ma-phan-hoi-tu-choi',
    title: 'Xử lý mã phản hồi của ngân hàng',
    kind: 'Lưu đồ quyết định',
    about: 'Từ chối mềm, từ chối cứng và lỗi tạm thời cần xử lý khác nhau thế nào.',
  },
  {
    id: '09-dong-tien-va-phi',
    title: 'Dòng tiền và phí của thẻ quốc tế',
    kind: 'Sơ đồ khối',
    about: 'Một khoản 1.000.000 ₫ đi qua issuer, mạng thẻ, acquirer và PSP, mỗi bên giữ lại một phần.',
    generated: true,
  },
  {
    id: '10-duong-ray-xuyen-bien-gioi',
    title: 'Bốn đường ray xuyên biên giới',
    kind: 'Sơ đồ khối',
    about: 'Thẻ, ví trung gian, chuyển khoản SWIFT và QR liên thông: phí, thời gian và chargeback khác nhau ra sao.',
  },
  {
    id: '11-kien-truc-ma-nguon',
    title: 'Kiến trúc mã nguồn của dự án',
    kind: 'Sơ đồ khối',
    about: 'Giao diện, bộ phát luồng, các luồng thanh toán, logic nghiệp vụ và nơi sinh sơ đồ.',
  },
  {
    id: '12-co-so-du-lieu-van-hanh',
    title: 'Cơ sở dữ liệu khi vận hành thật',
    kind: 'Sơ đồ thực thể',
    about: 'Khách hàng, sản phẩm, đơn hàng, thanh toán và giao hàng liên kết với nhau thế nào; số thẻ không bao giờ nằm trong bảng.',
  },
  {
    id: '13-trien-khai-va-bao-mat',
    title: 'Triển khai và các lớp bảo mật',
    kind: 'Sơ đồ khối',
    about: 'Từ máy lập trình tới CDN, tiêu đề bảo mật và đường đi riêng của số thẻ tới cổng thanh toán.',
  },
];
