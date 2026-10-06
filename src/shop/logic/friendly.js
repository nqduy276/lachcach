// Từ ngữ dành cho khách khi thanh toán. Cửa hàng không hiện tên bước kỹ thuật (3-D Secure, ISO 8583…):
// mỗi giai đoạn của luồng được gọi bằng một câu thường ngày. Phần kỹ thuật nằm ở Hậu trường.

export const FRIENDLY = {
  card: {
    prepare: { title: 'Kiểm tra thông tin thanh toán', hint: 'Đang kiểm tra thông tin thẻ của bạn…' },
    authenticate: { title: 'Xác thực với ngân hàng', hint: 'Ngân hàng đang xác minh bạn là chủ thẻ…' },
    authorize: { title: 'Ngân hàng phê duyệt', hint: 'Đang chờ ngân hàng phê duyệt giao dịch…' },
  },
  wallet: {
    prepare: { title: 'Mở thanh toán trên điện thoại', hint: 'Đang mở bảng thanh toán của ví…' },
    authenticate: { title: 'Xác nhận trên thiết bị', hint: 'Xác nhận bằng khuôn mặt hoặc vân tay của bạn…' },
    authorize: { title: 'Ngân hàng phê duyệt', hint: 'Đang chờ ngân hàng phê duyệt giao dịch…' },
  },
  paypal: {
    prepare: { title: 'Kết nối với PayPal', hint: 'Đang kết nối với PayPal…' },
    approve: { title: 'Xác nhận trong cửa sổ PayPal', hint: 'Hoàn tất bước xác nhận trong cửa sổ PayPal.' },
    capture: { title: 'Hoàn tất thanh toán', hint: 'Đang ghi nhận thanh toán của bạn…' },
  },
  vietqr: {
    prepare: { title: 'Tạo mã QR cho đơn hàng', hint: 'Đang tạo mã QR cho đơn hàng của bạn…' },
    pay: { title: 'Chuyển khoản bằng ứng dụng ngân hàng', hint: 'Đang chờ ngân hàng xác nhận khoản chuyển…' },
  },
};

/** Các giai đoạn khách thấy trong tiến trình: bỏ giai đoạn phải do shop kích hoạt và phần chuẩn bị từ trước. */
export function visiblePhases(flow) {
  const names = FRIENDLY[flow.id] ?? {};
  return flow.phases.filter((p) => !p.trigger && names[p.id]).map((p) => ({ id: p.id, ...names[p.id] }));
}

/** Mô tả ngắn từng phương thức trên màn hình thanh toán, bằng lời của khách. Mô tả kỹ thuật nằm ở trang Cách hoạt động. */
export const CHECKOUT_BLURB = {
  card: 'Visa hoặc Mastercard. Ngân hàng của bạn có thể hỏi mã xác nhận.',
  paypal: 'Trả bằng tài khoản PayPal. Cửa hàng không thấy thông tin thẻ của bạn.',
  wallet: 'Chạm và xác nhận bằng Face ID hoặc vân tay trên điện thoại.',
  vietqr: 'Quét mã bằng ứng dụng ngân hàng, tiền về trong vài giây. Chỉ dùng với tài khoản ở Việt Nam.',
};
