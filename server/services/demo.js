// Dữ liệu mẫu cho dashboard: dùng bộ sinh ngẫu nhiên có hạt giống của giao diện (sampleData) để tạo khách và đơn hàng giả trong
// cơ sở dữ liệu. Mọi bản ghi mẫu mang cờ sample = 1 và địa chỉ @mau.lachtach.test, nên xóa sạch được mà không đụng tới dữ liệu thật.

import { sampleData } from '../../src/shop/logic/analytics.js';
import { dayKey } from '../../src/shop/state/events.js';
import { listProducts, transaction } from '../db.js';
import { bumpEvent, insertOrder, upsertCustomer } from '../repo.js';

const FIRST = ['Minh', 'Anh', 'Lan', 'Hùng', 'Thảo', 'Quân', 'Linh', 'Phúc', 'Mai', 'Dũng', 'Hà', 'Nam', 'Trang', 'Khoa', 'Yến', 'Bảo'];
const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];
const LABEL = { standard: ['Giao tiêu chuẩn', '2 đến 4 ngày'], express: ['Giao nhanh', '1 đến 2 ngày'] };

export function seedDemo(db, { days = 90, customers = 60, today = new Date() } = {}) {
  const products = listProducts(db, { all: true });
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const { orders, events } = sampleData({ products, days, today });
  return transaction(db, () => {
    const ids = [];
    for (let i = 0; i < customers; i++) {
      const name = `${LAST[i % LAST.length]} ${FIRST[(i * 7) % FIRST.length]}`;
      const c = upsertCustomer(db, { email: `khach${String(i + 1).padStart(3, '0')}@mau.lachtach.test`, fullName: name, phone: `09${String(10000000 + i * 7919).slice(0, 8)}`, address: `${10 + i} Đường Mẫu`, city: 'TP. Hồ Chí Minh' }, { sample: 1, createdAt: new Date(today.getTime() - (days + 5) * 86400000).toISOString() });
      ids.push({ id: c.id, city: ['TP. Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng', 'Đà Lạt'][i % 6], name });
    }
    let n = 0;
    for (const o of orders) {
      const who = ids[(n * 13 + o.items.length * 3) % ids.length];
      const items = o.items.map((i) => ({ id: i.id, qty: i.qty, variant: '', name: byId[i.id].name, priceVnd: byId[i.id].priceVnd, costVnd: byId[i.id].costVnd }));
      const shippingId = o.shippingVnd > 30_000 ? 'express' : 'standard';
      const order = {
        id: `SAMPLE-${String(++n).padStart(5, '0')}`,
        createdAt: o.at.toISOString(),
        country: 'VN',
        items,
        pricing: { subtotalVnd: o.subtotalVnd, discountVnd: o.discountVnd, personalDiscountVnd: 0, shippingVnd: o.shippingVnd, totalVnd: o.totalVnd, promo: o.discountVnd ? 'LACHTACH10' : null },
        shipping: { id: shippingId, label: LABEL[shippingId][0], days: LABEL[shippingId][1] },
        customer: { fullName: who.name, city: o.city ?? who.city },
        fulfillment: 'delivered',
        payment: { method: o.method, state: 'SETTLED', history: [{ state: 'SETTLED', at: o.at.toISOString() }] },
      };
      insertOrder(db, { order, customerId: who.id, items, sample: 1 });
    }
    for (const [day, counts] of Object.entries(events)) for (const [name, count] of Object.entries(counts)) if (name !== 'paid') bumpEvent(db, name, day, count, 1);
    return { customers: ids.length, orders: orders.length, days: Object.keys(events).length, from: dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days)) };
  });
}

/** Xóa mọi bản ghi mẫu (khách, đơn, dòng hàng). Số đếm hành vi mẫu (sample = 1) cũng xóa; số đếm thật được giữ. */
export function clearDemo(db) {
  return transaction(db, () => {
    const orders = db.prepare('DELETE FROM orders WHERE sample = 1').run().changes;
    const customers = db.prepare('DELETE FROM customers WHERE sample = 1 AND id NOT IN (SELECT customer_id FROM orders)').run().changes;
    db.exec('DELETE FROM events WHERE sample = 1');
    return { orders, customers };
  });
}
