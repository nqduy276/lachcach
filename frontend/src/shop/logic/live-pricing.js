// Giá hiển thị cho khách: bản tính trong trình duyệt (priceCart) cộng với báo giá của máy chủ khi có.
// Máy chủ thêm ưu đãi dành riêng cho khách đã đăng nhập (hạng thành viên, khách mới, bạn bè giới thiệu) và là bên quyết định số tiền khi lập đơn;
// không có máy chủ thì giỏ hàng vẫn tính được như cũ, chỉ không có ưu đãi cá nhân.

import { PROMOS } from '#shared/commerce/pricing.js';

import { accountStore } from '../state/account.js';
import { api } from '../state/api.js';
import { priceLocalCart } from '../state/catalog-store.js';

let cache = null; // { key, quote }
let method = ''; // cách thanh toán đang chọn (chế độ bán thật): thu hộ COD có phí
const listeners = new Set();
let timer = null;
let inflight = 0;

// Ưu đãi cá nhân theo tài khoản đang đăng nhập (máy chủ nhận ra qua mã đăng nhập), nên đổi tài khoản là phải báo giá lại.
const keyOf = (s) => JSON.stringify([s.cart.map((l) => [l.id, l.variant, l.qty]), s.shipping, s.promo, accountStore.get()?.email ?? '', api.ref(), method]);
const payload = (s) => ({
  lines: s.cart.map((l) => ({ id: l.id, variant: l.variant, qty: l.qty })),
  shipping: s.shipping,
  promo: s.promo,
  ref: api.ref(),
  method: method || undefined,
});

/** Chọn cách thanh toán để báo giá tính đúng phí (chỉ có tác dụng ở chế độ bán thật). */
export const setQuoteMethod = (next) => {
  method = next ?? '';
};

/** Giỏ hàng đã tính tiền: ưu tiên báo giá máy chủ nếu còn khớp giỏ hàng hiện tại. */
export function pricedCart(s) {
  const local = priceLocalCart({ lines: s.cart, country: s.country, shipping: s.shipping, promo: s.promo });
  const q = cache && cache.key === keyOf(s) ? cache.quote : null;
  if (!q || !local.items.length) return { ...local, personal: null, personalDiscountVnd: 0, issues: [], fromServer: false };
  return {
    ...local,
    discountVnd: q.discountVnd,
    shippingVnd: q.shippingVnd,
    paymentFeeVnd: q.paymentFeeVnd ?? 0,
    totalVnd: q.totalVnd,
    freeShipping: q.freeShipping,
    freeShipRemainingVnd: q.freeShipRemainingVnd,
    promo: PROMOS[q.promo] ?? null,
    personal: q.personal,
    personalDiscountVnd: q.personalDiscountVnd,
    issues: q.issues ?? [],
    fromServer: true,
  };
}

/** Hỏi máy chủ báo giá cho giỏ hiện tại (gộp các lần gọi dồn dập trong 250 ms). */
export function refreshQuote(s) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!s.cart.length || !(await api.available())) return;
    const key = keyOf(s);
    if (cache?.key === key) return;
    inflight += 1;
    try {
      const { quote } = await api.quote(payload(s));
      cache = { key, quote };
      for (const fn of listeners) fn();
    } catch {
      // Máy chủ lỗi hoặc không đủ hàng: giữ bản tính trong trình duyệt.
    } finally {
      inflight -= 1;
    }
  }, 250);
}

export const onQuote = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Báo giá mới nhất cho giỏ này, chờ nếu đang tính dở. Dùng ngay trước khi thanh toán để số tiền khớp máy chủ. */
export async function freshQuote(s) {
  clearTimeout(timer);
  if (await api.available()) {
    const key = keyOf(s);
    if (cache?.key !== key) {
      try {
        const { quote } = await api.quote(payload(s));
        cache = { key, quote };
        for (const fn of listeners) fn();
      } catch {
        // dùng bản tính tại chỗ
      }
    }
  }
  return pricedCart(s);
}

export const isQuoting = () => inflight > 0;
export const resetQuote = () => {
  cache = null;
};
