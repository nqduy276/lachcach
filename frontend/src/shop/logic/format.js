// Hiển thị giá theo tiền tệ của nước khách đang chọn. Giá gốc luôn là VND.

import { COUNTRIES } from '#shared/data/countries.js';
import { convert, formatMoney, toMinor } from '#shared/domain/money.js';

export const currencyOf = (country) => COUNTRIES[country]?.currency ?? 'VND';

export function price(vnd, country) {
  const currency = currencyOf(country);
  return formatMoney(convert(toMinor(vnd, 'VND'), 'VND', currency), currency);
}

export const vndText = (vnd) => formatMoney(toMinor(vnd, 'VND'), 'VND');

export function dateText(iso) {
  // 06/10/2026, 14:30: định dạng medium của vi-VN ra "6 thg 10, 2026", đọc không tự nhiên.
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(
    new Date(iso),
  );
}
