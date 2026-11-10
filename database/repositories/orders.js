// Kho đơn hàng: ghi đơn, tra đơn, đổi trạng thái, hoàn tồn kho, và các thống kê mua hàng phục vụ gợi ý.

import { nowIso, PAID_LIST } from '../sql.js';
import { customerByEmail } from './customers.js';

const rowToOrder = (row) => {
  const payload = JSON.parse(row.payload);
  return { ...payload, fulfillment: row.fulfillment, payment: { ...payload.payment, state: row.payment_state } };
};

/** Ghi đơn và các dòng hàng; trừ tồn kho. Gọi trong giao dịch. */
export function insertOrder(db, { order, customerId, items, cardLast4 = null, referralUsed = null, sample = 0 }) {
  const p = order.pricing;
  db.prepare(
    `INSERT INTO orders (id, customer_id, created_at, payment_method, payment_state, card_last4, fulfillment, subtotal_vnd, discount_vnd, personal_discount_vnd, shipping_vnd, total_vnd,
                         promo, referral_used, shipping_option, ship_name, ship_phone, ship_address, ship_city, sample, payload)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    order.id,
    customerId,
    order.createdAt,
    order.payment.method,
    order.payment.state,
    cardLast4,
    order.fulfillment,
    p.subtotalVnd,
    p.discountVnd,
    p.personalDiscountVnd ?? 0,
    p.shippingVnd,
    p.totalVnd,
    p.promo,
    referralUsed,
    order.shipping.id,
    order.customer.fullName ?? '',
    order.customer.phone ?? '',
    order.customer.address ?? '',
    order.customer.city ?? '',
    sample,
    JSON.stringify(order),
  );
  const insertItem = db.prepare(
    'INSERT INTO order_items (order_id, product_id, variant, qty, unit_price_vnd, unit_cost_vnd, name) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const updateStock = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');
  for (const i of items) {
    insertItem.run(order.id, i.id, i.variant ?? '', i.qty, i.priceVnd, i.costVnd, i.name);
    if (!sample) updateStock.run(i.qty, i.id);
  }
}

export const orderExists = (db, id) => Boolean(db.prepare('SELECT 1 FROM orders WHERE id = ?').get(id));

export function getOrder(db, id) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  return row ? { ...rowToOrder(row), customerId: row.customer_id, sample: Boolean(row.sample) } : null;
}

/** Đơn của một khách (theo mã khách), mới nhất trước: dùng cho trang tài khoản. */
export const ordersOfCustomerId = (db, customerId, limit = 50) =>
  db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT ?').all(customerId, limit).map(rowToOrder);

/** Đơn của một khách (theo email), mới nhất trước. */
export function ordersOfCustomer(db, email) {
  const customer = customerByEmail(db, email);
  if (!customer) return [];
  return db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50').all(customer.id).map(rowToOrder);
}

export function listOrders(db, { limit = 500 } = {}) {
  return db
    .prepare('SELECT o.*, c.email AS customer_email FROM orders o JOIN customers c ON c.id = o.customer_id ORDER BY o.created_at DESC LIMIT ?')
    .all(limit)
    .map((row) => ({ ...rowToOrder(row), customerEmail: row.customer_email, sample: Boolean(row.sample) }));
}

/**
 * Sửa một đơn: `change` nhận bản đơn hiện tại (trạng thái giao hàng và thanh toán lấy từ cột) và trả về bản mới.
 * Hai trạng thái được ghi lại vào cột để truy vấn nhanh; phần còn lại nằm trong bản lưu JSON.
 */
export function updateOrder(db, id, change) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  const current = JSON.parse(row.payload);
  const next = change({ ...current, fulfillment: row.fulfillment, payment: { ...current.payment, state: row.payment_state } });
  db.prepare('UPDATE orders SET fulfillment = ?, payment_state = ?, payload = ? WHERE id = ?').run(
    next.fulfillment,
    next.payment.state,
    JSON.stringify(next),
    id,
  );
  return getOrder(db, id);
}

/** Cập nhật trạng thái của đơn (giao hàng, thanh toán) và ghi lại vào bản lưu JSON. */
export function updateOrderState(db, id, { fulfillment, paymentState }) {
  const at = nowIso();
  return updateOrder(db, id, (order) => ({
    ...order,
    fulfillment: fulfillment ?? order.fulfillment,
    payment: {
      ...order.payment,
      state: paymentState ?? order.payment.state,
      history: [...(order.payment.history ?? []), ...(paymentState ? [{ state: paymentState, at }] : [])],
    },
  }));
}

/** Cộng lại tồn kho của một đơn (khi hủy). Đơn mẫu không đụng tới tồn kho. */
export function restockOrder(db, id) {
  const sample = db.prepare('SELECT sample FROM orders WHERE id = ?').get(id)?.sample;
  if (sample !== 0) return 0;
  const items = db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(id);
  const update = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
  for (const i of items) update.run(i.qty, i.product_id);
  return items.reduce((n, i) => n + i.qty, 0);
}

// ── Gợi ý: những món hay được mua cùng nhau ───────────────────────
/** Món được mua cùng `productId` trong cùng một đơn, nhiều nhất trước. `confidence` là tỷ lệ đơn có `productId` cũng có món này. */
export function coPurchased(db, productId, limit = 6) {
  const base = db
    .prepare(
      `SELECT COUNT(DISTINCT i.order_id) AS n FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.product_id = ? AND o.payment_state IN (${PAID_LIST})`,
    )
    .get(productId).n;
  if (!base) return { orders: 0, items: [] };
  const rows = db
    .prepare(
      `SELECT b.product_id AS id, COUNT(DISTINCT b.order_id) AS support
       FROM order_items a JOIN order_items b ON a.order_id = b.order_id AND b.product_id <> a.product_id
       JOIN orders o ON o.id = a.order_id
       WHERE a.product_id = ? AND o.payment_state IN (${PAID_LIST})
       GROUP BY b.product_id ORDER BY support DESC, b.product_id LIMIT ?`,
    )
    .all(productId, limit);
  return { orders: base, items: rows.map((r) => ({ id: r.id, support: r.support, confidence: r.support / base })) };
}

/** Sản phẩm khách này đã mua (để gợi ý món khác hoặc mua lại). */
export const purchasedProducts = (db, email) => {
  const customer = customerByEmail(db, email);
  if (!customer) return [];
  return db
    .prepare(
      `SELECT DISTINCT i.product_id AS id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.customer_id = ? AND o.payment_state IN (${PAID_LIST})`,
    )
    .all(customer.id)
    .map((r) => r.id);
};

/** Số đơn đã thanh toán của từng sản phẩm: độ phổ biến, dùng khi chưa có dữ liệu mua cùng. */
export const popularity = (db) =>
  Object.fromEntries(
    db
      .prepare(
        `SELECT i.product_id AS id, SUM(i.qty) AS qty FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.payment_state IN (${PAID_LIST}) GROUP BY i.product_id`,
      )
      .all()
      .map((r) => [r.id, r.qty]),
  );

/** Đơn chuyển khoản còn đang chờ tiền và chưa đóng gói xong, tạo trước `cutoffIso`: ứng viên để tự hủy khi quá hạn. */
export const unpaidBankOrderIds = (db, cutoffIso) =>
  db
    .prepare(
      "SELECT id FROM orders WHERE payment_method = 'bank' AND payment_state = 'REQUIRES_ACTION' AND fulfillment = 'packing' AND sample = 0 AND created_at < ?",
    )
    .all(cutoffIso);
