// Mô tả bốn phương thức thanh toán trong demo: dùng cho màn hình thanh toán và bảng so sánh.
// `moneyNotes` trả lời câu hỏi "tiền đang ở đâu?" ở từng trạng thái giao dịch.

export const METHODS = {
  card: {
    id: 'card',
    name: 'Thẻ Visa / Mastercard',
    tagline: 'Dùng được ở hầu hết quốc gia. Khách nhập thẻ, ngân hàng xác thực qua 3-D Secure.',
    kind: 'Kéo tiền (pull)',
    model: 'Mạng thẻ: chủ thẻ, merchant, acquirer, issuer, cộng mạng Visa/Mastercard ở giữa',
    authentication: '3-D Secure 2 (OTP hoặc xác thực ngầm)',
    cardData: 'Merchant chỉ nhận token; số thẻ đi thẳng từ trình duyệt tới PSP',
    dispute: 'Chargeback qua mạng thẻ (thường trong 120 ngày)',
    reach: 'Toàn cầu',
    settlement: 'T+1 đến T+3 ngày làm việc',
    moneyNotes: {
      AUTHORIZED: 'Ngân hàng phát hành giữ chỗ số tiền trong hạn mức của khách. Chưa ghi nợ, chưa chuyển cho cửa hàng.',
      CAPTURED: 'Giao dịch nằm trong lô clearing. Khách vẫn thấy khoản "đang chờ xử lý".',
      SETTLED: 'Tiền đi theo chuỗi issuer → mạng thẻ → acquirer → PSP → cửa hàng. Khách được ghi nợ chính thức.',
    },
  },
  paypal: {
    id: 'paypal',
    name: 'PayPal',
    tagline: 'Ví trung gian đi đường quốc tế: trả bằng tài khoản PayPal, tính bằng USD theo tỷ giá của PayPal. Cửa hàng không thấy thông tin thẻ.',
    kind: 'Ví trung gian',
    model: 'Mô hình 3 bên: PayPal giữ tài khoản của cả khách lẫn cửa hàng và ghi sổ nội bộ',
    authentication: 'Đăng nhập PayPal (mật khẩu hoặc passkey, thêm 2FA khi cần)',
    cardData: 'Cửa hàng không thấy thẻ hay tài khoản ngân hàng của khách',
    dispute: 'Chính sách bảo vệ người mua / người bán của PayPal',
    reach: 'Hơn 200 thị trường (tại Việt Nam, mọi giao dịch PayPal đều là giao dịch quốc tế)',
    settlement: 'Ghi có ngay vào số dư PayPal; rút về ngân hàng mất vài ngày làm việc',
    moneyNotes: {
      AUTHORIZED: 'Khách đã đồng ý. PayPal xác nhận nguồn tiền dùng được nhưng chưa ghi sổ cho cửa hàng.',
      CAPTURED: 'PayPal ghi sổ ngay: trừ nguồn tiền của khách, cộng số dư PayPal của cửa hàng (đã trừ phí). Chưa có dòng tiền nào đi qua ngân hàng.',
      SETTLED: 'Cửa hàng rút tiền từ số dư PayPal về ngân hàng. Đây mới là lúc tiền chạm vào hệ thống ngân hàng, kèm quy đổi tiền tệ nếu khác VND.',
    },
  },
  wallet: {
    id: 'wallet',
    name: 'Apple Pay / Google Pay',
    tagline: 'Thẻ được token hóa trong điện thoại. Xác nhận bằng Face ID hoặc vân tay.',
    kind: 'Token hóa trên thiết bị',
    model: 'Ví giữ DPAN (số thẻ thay thế) cho từng thiết bị; giao dịch vẫn đi trên đường ray thẻ',
    authentication: 'Sinh trắc học + cryptogram dùng một lần',
    cardData: 'Merchant và PSP chỉ thấy DPAN và cryptogram, không thấy số thẻ thật',
    dispute: 'Như thẻ (chargeback qua mạng thẻ)',
    reach: 'Tùy thiết bị và ngân hàng phát hành có hỗ trợ',
    settlement: 'T+1 đến T+3 ngày làm việc (như thẻ)',
    moneyNotes: {
      AUTHORIZED: 'Giống thẻ: ngân hàng phát hành giữ chỗ tiền, chưa ghi nợ.',
      CAPTURED: 'Giao dịch nằm trong lô clearing chờ cuối ngày.',
      SETTLED: 'Tiền về cửa hàng theo đường ray thẻ, đã trừ phí.',
    },
  },
  vietqr: {
    id: 'vietqr',
    name: 'VietQR (chuyển khoản nhanh)',
    tagline: 'Quét mã bằng ứng dụng ngân hàng. Tiền về trong vài giây. Chỉ dùng trong nước.',
    kind: 'Đẩy tiền (push)',
    model: 'Chuyển khoản nhanh 24/7 qua NAPAS, không có mạng thẻ',
    authentication: 'PIN hoặc sinh trắc học trong ứng dụng ngân hàng của khách',
    cardData: 'Không có thẻ: khách chủ động chuyển tiền',
    dispute: 'Không có chargeback; tranh chấp xử lý qua ngân hàng',
    reach: 'Việt Nam; NAPAS đang liên thông QR với một số nước (ví dụ Thái Lan)',
    settlement: 'Vào tài khoản cửa hàng sau vài giây; ngân hàng bù trừ ròng cuối ngày',
    moneyNotes: {
      CAPTURED: 'Ngân hàng của khách đã ghi nợ và ngân hàng của cửa hàng đã ghi có. Tiền đã về tài khoản cửa hàng, không có bước "giữ chỗ".',
      SETTLED: 'Các ngân hàng bù trừ ròng qua NAPAS và quyết toán tại tài khoản ở Ngân hàng Nhà nước.',
    },
  },
};

export const METHOD_LIST = Object.values(METHODS);

/** Hai cách thanh toán của chế độ bán thật (không có trong bảng so sánh ở trang Cách hoạt động). */
export const LIVE_METHODS = {
  cod: { id: 'cod', name: 'Thanh toán khi nhận hàng (COD)', short: 'COD' },
  bank: { id: 'bank', name: 'Chuyển khoản ngân hàng', short: 'Chuyển khoản' },
};

/** Tên hiển thị của một phương thức, dù là mô phỏng hay bán thật. */
export const methodName = (id) => (METHODS[id] ?? LIVE_METHODS[id])?.name ?? id;

/** VietQR chỉ khả dụng với khách có tài khoản ngân hàng Việt Nam. */
export function methodAvailability(methodId, country) {
  if (methodId === 'vietqr' && country !== 'VN') {
    return { ok: false, reason: 'VietQR chỉ dùng được với tài khoản ngân hàng Việt Nam. Chọn khách ở Việt Nam để thử.' };
  }
  return { ok: true };
}
