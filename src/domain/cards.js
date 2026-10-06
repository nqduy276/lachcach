// Kiểm tra thẻ phía trình duyệt: Luhn, nhận diện mạng thẻ theo BIN, hạn dùng, CVC.
// Chỉ để DEMO. Hệ thống thật không bao giờ xử lý số thẻ trên server của merchant (xem content/co-che/02-the-visa-mastercard.md).

export const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');

/** Thuật toán Luhn (mod 10): phát hiện gõ sai số thẻ trước khi gửi đi. */
export function luhnValid(pan) {
  const digits = digitsOnly(pan);
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const NETWORKS = [
  { id: 'visa', label: 'Visa', test: /^4/, lengths: [13, 16, 19], cvc: 3 },
  {
    id: 'mastercard',
    label: 'Mastercard',
    test: /^(5[1-5]|2(2[2-9][1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720))/,
    lengths: [16],
    cvc: 3,
  },
  { id: 'amex', label: 'American Express', test: /^3[47]/, lengths: [15], cvc: 4 },
  { id: 'jcb', label: 'JCB', test: /^35(2[89]|[3-8]\d)/, lengths: [16, 17, 18, 19], cvc: 3 },
];

export const UNKNOWN_NETWORK = { id: 'unknown', label: 'Thẻ', cvc: 3, lengths: [16] };

/** BIN/IIN (6–8 số đầu) quyết định thẻ thuộc mạng nào và ngân hàng phát hành nào. */
export function detectNetwork(pan) {
  const digits = digitsOnly(pan);
  return NETWORKS.find((n) => n.test.test(digits)) ?? UNKNOWN_NETWORK;
}

export function formatPan(pan) {
  const digits = digitsOnly(pan).slice(0, 19);
  if (detectNetwork(digits).id === 'amex') {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  }
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

export function maskPan(pan) {
  const digits = digitsOnly(pan);
  if (digits.length < 10) return digits;
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
}

export const cardBin = (pan) => digitsOnly(pan).slice(0, 6);
export const cardLast4 = (pan) => digitsOnly(pan).slice(-4);

export function formatExpiry(value) {
  const digits = digitsOnly(value).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function expiryValid(value, now = new Date()) {
  const m = /^(\d{2})\/(\d{2})$/.exec(value ?? '');
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  // Thẻ còn hiệu lực đến hết ngày cuối của tháng hết hạn.
  return new Date(year, month, 1) > now;
}

export function cvcValid(value, pan) {
  const need = detectNetwork(pan).cvc;
  return digitsOnly(value).length === need;
}

/** Trả về danh sách lỗi (rỗng = hợp lệ) để hiển thị cạnh ô nhập. */
export function validateCard({ pan, expiry, cvc, name }, now = new Date()) {
  const errors = {};
  if (!luhnValid(pan)) errors.pan = 'Số thẻ không hợp lệ (không qua kiểm tra Luhn).';
  if (!expiryValid(expiry, now)) errors.expiry = 'Hạn thẻ phải có dạng MM/YY và chưa hết hạn.';
  if (!cvcValid(cvc, pan)) errors.cvc = `CVC gồm ${detectNetwork(pan).cvc} chữ số.`;
  if (!String(name ?? '').trim()) errors.name = 'Nhập tên in trên thẻ.';
  return errors;
}
