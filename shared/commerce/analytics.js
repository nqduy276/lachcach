// Phân tích bán hàng cho khu quản trị: gom đơn hàng và số đếm hành vi thành các chỉ số kinh doanh
// (doanh thu, số đơn, giá trị đơn trung bình, tỷ lệ chuyển đổi, phễu, chi phí thanh toán, lợi nhuận đóng góp).
// Hàm thuần, có test. Dữ liệu mẫu là sinh ngẫu nhiên có hạt giống cố định, chỉ để trang quản trị không trống
// khi chưa có đơn thật; luôn được gắn nhãn là dữ liệu mẫu ở giao diện.

import { FEE_SCHEDULES } from '../data/feeSchedules.js';
import { computeFees } from '../domain/fees.js';
import { dayKey } from './events.js';

/** Trạng thái thanh toán tính là đã có tiền chắc chắn (hoặc đã được ngân hàng giữ chỗ). */
export const PAID_STATES = new Set(['AUTHORIZED', 'CAPTURED', 'SETTLED']);

/**
 * Đơn hàng dạng phẳng, dùng chung cho đơn thật và đơn mẫu.
 * @typedef {{ id: string, at: Date, country: string, method: string, paid: boolean, subtotalVnd: number,
 *   discountVnd: number, shippingVnd: number, totalVnd: number, items: {id: string, qty: number}[], sample: boolean }} FlatOrder
 */

/** Tên thành phố khách nhập tự do → nhóm gần đúng để thống kê. */
const cityOf = (text = '') => {
  const t = text.trim().toLowerCase();
  if (!t) return 'Khác';
  if (/(h[oồ] ch[ií] minh|hcm|s[aà]i g[oòòn]|sg)/.test(t)) return 'TP. Hồ Chí Minh';
  if (/h[aà] n[oộ]i|hn/.test(t)) return 'Hà Nội';
  if (/[đd][aà] n[ẵa]ng/.test(t)) return 'Đà Nẵng';
  if (/c[aầ]n th[ơo]/.test(t)) return 'Cần Thơ';
  if (/h[aả]i ph[oò]ng/.test(t)) return 'Hải Phòng';
  if (/[đd][aà] l[aạ]t/.test(t)) return 'Đà Lạt';
  return 'Khác';
};

/** Đơn trong kho cửa hàng (store.get().orders) → dạng phẳng. */
export function flattenOrders(orders) {
  return orders.map((o) => ({
    id: o.id,
    at: new Date(o.createdAt),
    country: 'VN',
    city: cityOf(o.customer?.city),
    method: o.payment.method,
    paid: PAID_STATES.has(o.payment.state),
    subtotalVnd: o.pricing.subtotalVnd,
    discountVnd: o.pricing.discountVnd,
    shippingVnd: o.pricing.shippingVnd,
    totalVnd: o.pricing.totalVnd,
    items: o.items.map((i) => ({ id: i.id, qty: i.qty })),
    sample: false,
  }));
}

// Dữ liệu mẫu
/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống thì cùng kết quả. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickWeighted = (rand, entries) => {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of entries) {
    r -= w;
    if (r <= 0) return value;
  }
  return entries[entries.length - 1][0];
};

// Cửa hàng chỉ giao trong nước: khách đều ở Việt Nam, phân theo thành phố nhận hàng.
const CITY_MIX = [
  ['TP. Hồ Chí Minh', 36],
  ['Hà Nội', 26],
  ['Đà Nẵng', 8],
  ['Cần Thơ', 5],
  ['Hải Phòng', 4],
  ['Đà Lạt', 5],
  ['Khác', 16],
];
const METHOD_MIX = [
  ['card', 40],
  ['wallet', 22],
  ['vietqr', 31],
  ['paypal', 7],
];
// Xác suất thanh toán thất bại theo phương thức (ngân hàng từ chối, hết hạn mã QR, bỏ cuộc giữa chừng).
const FAIL_RATE = { card: 0.07, wallet: 0.03, paypal: 0.03, vietqr: 0.06 };

/**
 * Sinh `days` ngày bán hàng gần nhất tính tới hết `today` (hôm nay mới qua một nửa ngày).
 * Lượt xem tăng đều theo tuần, cuối tuần đông hơn, có một đợt khuyến mãi tăng lượt xem.
 * @returns {{ orders: FlatOrder[], events: Record<string, Record<string, number>> }}
 */
export function sampleData({ products, days = 90, today = new Date(), seed = 20261114 }) {
  const rand = rng(seed);
  const orders = [];
  const events = {};
  // Món rẻ bán nhiều hơn món đắt; món được chọn nhiều (featured) nhỉnh hơn một chút.
  const catalog = products.map((p) => [p.id, (p.priceVnd < 200_000 ? 3 : p.priceVnd < 400_000 ? 1.6 : 0.55) * (p.featured ? 1.25 : 1)]);
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  let serial = 1000;

  for (let back = days; back >= 0; back--) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const week = (days - back) / 7;
    const weekday = date.getDay(); // 0 là Chủ nhật
    const season = weekday === 0 || weekday === 6 ? 1.22 : weekday === 5 ? 1.1 : 1;
    const promo = back >= 40 && back <= 44 ? 1.55 : 1;
    const partial = back === 0 ? 0.55 : 1; // hôm nay mới qua một nửa ngày
    const views = Math.round((150 + week * 7) * season * promo * partial * (0.9 + rand() * 0.2));
    const carts = Math.round(views * (0.07 + rand() * 0.015));
    const checkouts = Math.round(carts * (0.56 + rand() * 0.06));
    const attempts = Math.round(checkouts * (0.8 + rand() * 0.06));

    let paid = 0;
    let failed = 0;
    for (let i = 0; i < attempts; i++) {
      const city = pickWeighted(rand, CITY_MIX);
      const method = pickWeighted(rand, METHOD_MIX);
      if (rand() < FAIL_RATE[method]) {
        failed++;
        continue;
      }
      paid++;
      const lines = 1 + (rand() < 0.42 ? 1 : 0) + (rand() < 0.14 ? 1 : 0);
      const items = [];
      for (let l = 0; l < lines; l++) {
        const id = pickWeighted(rand, catalog);
        if (!items.some((x) => x.id === id)) items.push({ id, qty: rand() < 0.22 ? 2 : 1 });
      }
      const subtotalVnd = items.reduce((s, x) => s + byId[x.id].priceVnd * x.qty, 0);
      const discountVnd = rand() < (promo > 1 ? 0.45 : 0.12) ? Math.min(100_000, Math.round(subtotalVnd * 0.1)) : 0;
      const shippingVnd = subtotalVnd - discountVnd >= 400_000 ? 0 : 30_000;
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 7 + Math.floor(rand() * 15), Math.floor(rand() * 60));
      orders.push({
        id: `S-${++serial}`,
        at,
        country: 'VN',
        city,
        method,
        paid: true,
        subtotalVnd,
        discountVnd,
        shippingVnd,
        totalVnd: subtotalVnd - discountVnd + shippingVnd,
        items,
        sample: true,
      });
    }
    events[dayKey(date)] = { view: views, cart: carts, checkout: checkouts, paid, failed };
  }
  return { orders, events };
}

// Tổng hợp
const sum = (list, pick) => list.reduce((s, x) => s + pick(x), 0);

/**
 * @param {{ orders: FlatOrder[], events: Record<string, Record<string, number>>, products: object[],
 *           from: Date, to: Date }} input   khoảng ngày tính cả hai đầu
 */
export function summarize({ orders, events, products, from, to }) {
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const fromKey = dayKey(from);
  const toKey = dayKey(to);
  const inRange = (d) => {
    const k = dayKey(d);
    return k >= fromKey && k <= toKey;
  };

  const paidOrders = orders.filter((o) => o.paid && inRange(o.at));
  const dayCounts = Object.entries(events).filter(([k]) => k >= fromKey && k <= toKey);
  const count = (name) => sum(dayCounts, ([, v]) => v[name] ?? 0);

  const grossVnd = sum(paidOrders, (o) => o.totalVnd);
  const merchandiseVnd = sum(paidOrders, (o) => o.subtotalVnd - o.discountVnd);
  const cogsVnd = sum(paidOrders, (o) => sum(o.items, (i) => (byId[i.id]?.costVnd ?? 0) * i.qty));

  // Phí thanh toán tính bằng đúng biểu phí của dự án (domain/fees.js), từng đơn một.
  let feesVnd = 0;
  const byMethod = {};
  const byCity = {};
  for (const o of paidOrders) {
    // COD và chuyển khoản (chế độ bán thật) không qua cổng thanh toán nên không có biểu phí.
    const fee = o.method in FEE_SCHEDULES ? (computeFees({ method: o.method, country: o.country, grossSettleMinor: o.totalVnd })?.totalFeeMinor ?? 0) : 0;
    feesVnd += fee;
    const m = (byMethod[o.method] ??= { orders: 0, revenueVnd: 0, feesVnd: 0 });
    m.orders += 1;
    m.revenueVnd += o.totalVnd;
    m.feesVnd += fee;
    const c = (byCity[o.city ?? 'Khác'] ??= { orders: 0, revenueVnd: 0 });
    c.orders += 1;
    c.revenueVnd += o.totalVnd;
  }

  const byDayMap = {};
  for (let d = new Date(from); dayKey(d) <= toKey; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))
    byDayMap[dayKey(d)] = { date: dayKey(d), revenueVnd: 0, orders: 0 };
  for (const o of paidOrders) {
    const row = byDayMap[dayKey(o.at)];
    if (row) {
      row.revenueVnd += o.totalVnd;
      row.orders += 1;
    }
  }

  const productMap = {};
  for (const o of paidOrders) {
    for (const i of o.items) {
      const p = byId[i.id];
      const row = (productMap[i.id] ??= { id: i.id, name: p?.short ?? i.id, qty: 0, revenueVnd: 0 });
      row.qty += i.qty;
      row.revenueVnd += (p?.priceVnd ?? 0) * i.qty;
    }
  }

  // Phương thức: thêm tỷ lệ thành công khi có số đếm thất bại (chỉ dữ liệu mẫu và đơn thật có ghi nhận).
  const failed = count('failed');
  const paidCount = paidOrders.length;
  const views = count('view');

  return {
    orders: paidCount,
    grossVnd,
    merchandiseVnd,
    cogsVnd,
    feesVnd,
    feePct: grossVnd ? feesVnd / grossVnd : 0,
    contributionVnd: merchandiseVnd - cogsVnd - feesVnd,
    contributionPct: merchandiseVnd ? (merchandiseVnd - cogsVnd - feesVnd) / merchandiseVnd : 0,
    aovVnd: paidCount ? Math.round(grossVnd / paidCount) : 0,
    units: sum(paidOrders, (o) => sum(o.items, (i) => i.qty)),
    funnel: { view: views, cart: count('cart'), checkout: count('checkout'), paid: paidCount, failed },
    conversion: views ? paidCount / views : 0,
    paymentSuccess: paidCount + failed ? paidCount / (paidCount + failed) : 1,
    byDay: Object.values(byDayMap),
    byMethod,
    byCity,
    topProducts: Object.values(productMap)
      .sort((a, b) => b.revenueVnd - a.revenueVnd)
      .slice(0, 6),
  };
}

/** Ngày bắt đầu của khoảng "n ngày gần nhất tính cả hôm nay". */
export const rangeStart = (days, today = new Date()) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));

/** Điểm hòa vốn theo tháng: chi phí cố định chia cho đóng góp trên mỗi đơn (đã trừ giá vốn và phí thanh toán). */
export function breakEven({ fixedCostVnd, contributionPerOrderVnd }) {
  if (contributionPerOrderVnd <= 0) return { orders: Infinity };
  return { orders: Math.ceil(fixedCostVnd / contributionPerOrderVnd) };
}
