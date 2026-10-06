// Tính tiền giỏ hàng: tạm tính, mã giảm giá, phí vận chuyển và tổng cộng. Hàm thuần, có test.
// Mọi số tiền ở đây là VND (tiền niêm yết của shop); đổi sang tiền của khách ở lớp hiển thị.

import { productById } from '../state/catalog-store.js';

export const SHIPPING_ZONES = {
  domestic: {
    freeFromVnd: 400_000,
    options: {
      standard: { label: 'Giao tiêu chuẩn', days: '2 đến 4 ngày', minDays: 2, maxDays: 4, vnd: 30_000 },
      express: { label: 'Giao nhanh', days: '1 đến 2 ngày', minDays: 1, maxDays: 2, vnd: 65_000 },
    },
  },
};

export const PROMOS = {
  LACHTACH10: { code: 'LACHTACH10', label: 'Giảm 10%, tối đa 100.000 ₫', type: 'percent', value: 0.1, capVnd: 100_000 },
  FREESHIP: { code: 'FREESHIP', label: 'Miễn phí giao tiêu chuẩn', type: 'freeship' },
};

/** Cửa hàng chỉ giao hàng trong nước Việt Nam: mọi đơn dùng bảng phí nội địa. */
export const zoneFor = () => SHIPPING_ZONES.domestic;

export const lineKey = (id, variant = '') => `${id}|${variant}`;

/**
 * @param {{ lines: {id: string, variant?: string, qty: number}[], country: string,
 *           shipping?: 'standard'|'express', promo?: string, lookup?: (id: string) => object | undefined }} input
 *   `lookup` tra sản phẩm theo mã; mặc định là kho trong trình duyệt, máy chủ truyền hàm tra bảng sản phẩm của nó.
 */
export function priceCart({ lines, country, shipping = 'standard', promo = '', lookup = productById }) {
  const zone = zoneFor(country);
  const items = lines
    .map((l) => ({ ...l, product: lookup(l.id) }))
    .filter((l) => l.product && l.qty > 0)
    .map((l) => ({ ...l, lineVnd: l.product.priceVnd * l.qty }));

  const subtotalVnd = items.reduce((sum, i) => sum + i.lineVnd, 0);
  const code = PROMOS[String(promo).trim().toUpperCase()];

  let discountVnd = 0;
  if (code?.type === 'percent') discountVnd = Math.min(Math.round(subtotalVnd * code.value), code.capVnd);

  const afterDiscount = subtotalVnd - discountVnd;
  const option = zone.options[shipping] ?? zone.options.standard;
  const freeShipping = shipping === 'standard' && subtotalVnd > 0 && (afterDiscount >= zone.freeFromVnd || code?.type === 'freeship');
  const shippingVnd = subtotalVnd === 0 ? 0 : freeShipping ? 0 : option.vnd;

  return {
    items,
    count: items.reduce((sum, i) => sum + i.qty, 0),
    subtotalVnd,
    discountVnd,
    shippingVnd,
    totalVnd: afterDiscount + shippingVnd,
    promo: code ?? null,
    freeShipFromVnd: zone.freeFromVnd,
    freeShipRemainingVnd: Math.max(0, zone.freeFromVnd - afterDiscount),
    freeShipping,
  };
}

/** Khoảng ngày dự kiến nhận hàng, ví dụ "8 đến 12 tháng 10". */
export function deliveryWindow(option, from = new Date()) {
  const add = (days) => new Date(from.getTime() + days * 86_400_000);
  const a = add(option.minDays);
  const b = add(option.maxDays);
  const month = (d) => d.getMonth() + 1;
  return a.getMonth() === b.getMonth() ? `${a.getDate()} đến ${b.getDate()} tháng ${month(b)}` : `${a.getDate()}/${month(a)} đến ${b.getDate()}/${month(b)}`;
}
