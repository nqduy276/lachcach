// Số liệu cho dashboard quản trị, tính từ cơ sở dữ liệu bằng đúng các hàm thuần của giao diện (shared/commerce/analytics.js),
// nên số trên dashboard và số tính ở máy chủ luôn khớp nhau.

import { eventDays, listCustomers, listOrders, listProducts, shareStats } from '#database/repositories/index.js';
import { flattenOrders, summarize } from '#shared/commerce/analytics.js';
import { dayKey } from '#shared/commerce/events.js';

import { tierFor } from './pricing.js';

/** Toàn bộ dữ liệu thô cho giao diện quản trị: đơn (đúng dạng đơn của cửa hàng), số đếm hành vi theo ngày, khách hàng. */
export function adminData(db) {
  return { orders: listOrders(db), events: eventDays(db), customers: listCustomers(db), shares: shareStats(db) };
}

export function summary(db, { days = 30, today = new Date() } = {}) {
  const orders = flattenOrders(listOrders(db, { limit: 5000 }));
  const to = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const from = new Date(to.getFullYear(), to.getMonth(), to.getDate() - (days - 1));
  const base = summarize({ orders, events: eventDays(db), products: listProducts(db, { all: true }), from, to });

  const customers = listCustomers(db).filter((c) => c.orders > 0);
  const tiers = {};
  for (const c of customers) tiers[tierFor(c.spendVnd).id] = (tiers[tierFor(c.spendVnd).id] ?? 0) + 1;
  return {
    range: { from: dayKey(from), to: dayKey(to), days },
    ...base,
    customers: {
      total: listCustomers(db).length,
      buyers: customers.length,
      returning: customers.filter((c) => c.orders > 1).length,
      tiers,
      top: customers.slice(0, 5).map((c) => ({ name: c.fullName, city: c.city, orders: c.orders, spendVnd: c.spendVnd })),
    },
    shares: shareStats(db),
  };
}
