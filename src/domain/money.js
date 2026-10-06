// Tiền tệ: mọi số tiền lưu dạng số nguyên "minor unit" (VND/JPY: đồng/yên, USD/EUR: cent)
// để tránh lỗi số thực. Tỷ giá là số MINH HỌA cố định, quy đổi qua VND làm trung gian.

export const CURRENCIES = {
  VND: { symbol: '₫', decimals: 0, locale: 'vi-VN', vndPerUnit: 1 },
  USD: { symbol: '$', decimals: 2, locale: 'en-US', vndPerUnit: 25400 },
  EUR: { symbol: '€', decimals: 2, locale: 'de-DE', vndPerUnit: 27600 },
  JPY: { symbol: '¥', decimals: 0, locale: 'ja-JP', vndPerUnit: 170 },
};

export const SETTLEMENT_CURRENCY = 'VND';

const cur = (code) => {
  const c = CURRENCIES[code];
  if (!c) throw new Error(`Tiền tệ không hỗ trợ: ${code}`);
  return c;
};

export const toMinor = (major, code) => Math.round(major * 10 ** cur(code).decimals);
export const toMajor = (minor, code) => minor / 10 ** cur(code).decimals;

/** Quy đổi theo tỷ giá trung bình (mid-market) minh họa. */
export function convert(minor, from, to) {
  if (from === to) return minor;
  const vnd = toMajor(minor, from) * cur(from).vndPerUnit;
  return toMinor(vnd / cur(to).vndPerUnit, to);
}

export function formatMoney(minor, code) {
  const { locale, decimals } = cur(code);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(toMajor(minor, code));
}

/** Tỷ giá hiển thị: 1 đơn vị `from` = ? VND. */
export const vndPerUnit = (code) => cur(code).vndPerUnit;
