// Truy vấn dữ liệu: khách hàng, đơn hàng, số đếm hành vi, tin nhắn, chia sẻ, giới thiệu.
// Mọi câu lệnh dùng tham số (không ghép chuỗi từ dữ liệu người dùng) nên không bị chèn SQL.

import { randomBytes } from 'node:crypto';
import { PAID_STATES } from '../src/shop/logic/analytics.js';
import { transaction } from './db.js';
import { redactContact } from './privacy.js';

const nowIso = () => new Date().toISOString();
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const PAID_LIST = [...PAID_STATES].map((s) => `'${s}'`).join(',');

const newReferralCode = (db) => {
  for (;;) {
    const bytes = randomBytes(6);
    const code = `LT-${Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')}`;
    if (!db.prepare('SELECT 1 FROM customers WHERE referral_code = ?').get(code)) return code;
  }
};

const normEmail = (email) => String(email ?? '').trim().toLowerCase();

// ── Khách hàng ────────────────────────────────────────────────────
export const customerByEmail = (db, email) => db.prepare('SELECT * FROM customers WHERE email = ?').get(normEmail(email)) ?? null;
export const customerByCode = (db, code) => db.prepare('SELECT * FROM customers WHERE referral_code = ?').get(String(code ?? '').trim().toUpperCase()) ?? null;

export const customerById = (db, id) => db.prepare('SELECT * FROM customers WHERE id = ?').get(id) ?? null;

/** Đặt (hoặc đổi) mật khẩu đã băm cho tài khoản; kèm họ tên nếu có. */
export function setCredentials(db, id, passwordHash, fullName = null) {
  db.prepare('UPDATE customers SET password_hash = ?, full_name = COALESCE(NULLIF(?, \'\'), full_name) WHERE id = ?').run(passwordHash, fullName ?? '', id);
}

export const updateProfile = (db, id, { fullName, phone, address, city }) => db.prepare('UPDATE customers SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?').run(fullName, phone, address, city, id);

/** Tạo khách mới hoặc cập nhật thông tin giao hàng của khách cũ (theo email). */
export function upsertCustomer(db, info, { referredBy = null, sample = 0, createdAt = nowIso() } = {}) {
  const email = normEmail(info.email);
  const existing = customerByEmail(db, email);
  if (existing) {
    db.prepare('UPDATE customers SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?').run(info.fullName ?? existing.full_name, info.phone ?? existing.phone, info.address ?? existing.address, info.city ?? existing.city, existing.id);
    return { ...customerByEmail(db, email), isNew: false };
  }
  db.prepare('INSERT INTO customers (email, full_name, phone, address, city, referral_code, referred_by, sample, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(email, info.fullName ?? '', info.phone ?? '', info.address ?? '', info.city ?? '', newReferralCode(db), referredBy, sample, createdAt);
  return { ...customerByEmail(db, email), isNew: true };
}

/** Số đơn đã thanh toán và tổng chi tiêu của một khách: cơ sở để xếp hạng thành viên. */
export function customerStats(db, email) {
  const customer = customerByEmail(db, email);
  if (!customer) return { customer: null, orders: 0, spendVnd: 0, referrals: 0 };
  const row = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_vnd), 0) AS spend FROM orders WHERE customer_id = ? AND payment_state IN (${PAID_LIST})`).get(customer.id);
  const refs = db.prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?').get(customer.id).n;
  return { customer, orders: row.orders, spendVnd: row.spend, referrals: refs };
}

export const listCustomers = (db) =>
  db
    .prepare(
      `SELECT c.id, c.email, c.full_name AS fullName, c.phone, c.city, c.referral_code AS referralCode, c.sample, c.created_at AS createdAt,
              COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.payment_state IN (${PAID_LIST}) THEN o.total_vnd ELSE 0 END), 0) AS spendVnd
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY spendVnd DESC, c.id`,
    )
    .all();

// ── Đơn hàng ──────────────────────────────────────────────────────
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
  ).run(order.id, customerId, order.createdAt, order.payment.method, order.payment.state, cardLast4, order.fulfillment, p.subtotalVnd, p.discountVnd, p.personalDiscountVnd ?? 0, p.shippingVnd, p.totalVnd, p.promo, referralUsed, order.shipping.id, order.customer.fullName ?? '', order.customer.phone ?? '', order.customer.address ?? '', order.customer.city ?? '', sample, JSON.stringify(order));
  const insertItem = db.prepare('INSERT INTO order_items (order_id, product_id, variant, qty, unit_price_vnd, unit_cost_vnd, name) VALUES (?, ?, ?, ?, ?, ?, ?)');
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
export const ordersOfCustomerId = (db, customerId, limit = 50) => db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT ?').all(customerId, limit).map(rowToOrder);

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

/** Cập nhật trạng thái của đơn (giao hàng, thanh toán) và ghi lại vào bản lưu JSON. */
export function updateOrderState(db, id, { fulfillment, paymentState }) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!row) return null;
  const payload = JSON.parse(row.payload);
  const at = nowIso();
  const nextFulfillment = fulfillment ?? row.fulfillment;
  const nextState = paymentState ?? row.payment_state;
  payload.fulfillment = nextFulfillment;
  payload.payment = { ...payload.payment, state: nextState, history: [...(payload.payment.history ?? []), ...(paymentState ? [{ state: paymentState, at }] : [])] };
  db.prepare('UPDATE orders SET fulfillment = ?, payment_state = ?, payload = ? WHERE id = ?').run(nextFulfillment, nextState, JSON.stringify(payload), id);
  return getOrder(db, id);
}

// ── Gợi ý: những món hay được mua cùng nhau ───────────────────────
/** Món được mua cùng `productId` trong cùng một đơn, nhiều nhất trước. `confidence` là tỷ lệ đơn có `productId` cũng có món này. */
export function coPurchased(db, productId, limit = 6) {
  const base = db.prepare(`SELECT COUNT(DISTINCT i.order_id) AS n FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.product_id = ? AND o.payment_state IN (${PAID_LIST})`).get(productId).n;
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
  return db.prepare(`SELECT DISTINCT i.product_id AS id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.customer_id = ? AND o.payment_state IN (${PAID_LIST})`).all(customer.id).map((r) => r.id);
};

/** Số đơn đã thanh toán của từng sản phẩm: độ phổ biến, dùng khi chưa có dữ liệu mua cùng. */
export const popularity = (db) => Object.fromEntries(db.prepare(`SELECT i.product_id AS id, SUM(i.qty) AS qty FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.payment_state IN (${PAID_LIST}) GROUP BY i.product_id`).all().map((r) => [r.id, r.qty]));

// ── Số đếm hành vi ────────────────────────────────────────────────
export function bumpEvent(db, name, day, count = 1, sample = 0) {
  db.prepare('INSERT INTO events (day, name, sample, count) VALUES (?, ?, ?, ?) ON CONFLICT(day, name, sample) DO UPDATE SET count = count + excluded.count').run(day, name, sample, count);
}
/** Số đếm theo ngày: { '2026-10-06': { view: 120, cart: 9, ... } }. Gộp số thật và số mẫu. */
export function eventDays(db) {
  const days = {};
  for (const r of db.prepare('SELECT day, name, SUM(count) AS count FROM events GROUP BY day, name').all()) (days[r.day] ??= {})[r.name] = r.count;
  return days;
}

// ── Trợ lý, chia sẻ, giới thiệu ───────────────────────────────────
/**
 * Lịch sử trò chuyện: chỉ cho tài khoản đã đăng nhập (khách chưa đăng nhập không được lưu gì). Mỗi lượt (câu hỏi và câu trả lời) ghi
 * trong một giao dịch, rồi cắt bớt tin cũ để mỗi người giữ tối đa `keep` tin: truy vấn cắt chạy trên chỉ mục (customer_id, id).
 * Email và số điện thoại gõ trong câu hỏi bị che trước khi lưu.
 */
export function saveChatTurn(db, customerId, { user, bot, intent = null }, { keep = 50, at = nowIso() } = {}) {
  const hidden = (text) => redactContact(text).slice(0, 1000);
  transaction(db, () => {
    const insert = db.prepare('INSERT INTO chat_messages (customer_id, role, text, intent, created_at) VALUES (?, ?, ?, ?, ?)');
    insert.run(customerId, 'user', hidden(user), null, at);
    insert.run(customerId, 'bot', String(bot ?? '').slice(0, 1000), intent, at);
    db.prepare('DELETE FROM chat_messages WHERE customer_id = ? AND id <= (SELECT id FROM chat_messages WHERE customer_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?)').run(customerId, customerId, keep);
  });
}
/** Tin mới nhất của một khách (cũ trước). `since` là mốc ISO: tin cũ hơn không trả về, kể cả khi lần dọn kế tiếp chưa chạy. */
export const chatHistory = (db, customerId, limit = 20, since = '') =>
  db.prepare('SELECT role, text, intent, created_at AS at FROM chat_messages WHERE customer_id = ? AND created_at >= ? ORDER BY id DESC LIMIT ?').all(customerId, since, limit).reverse();
export const clearChat = (db, customerId) => Number(db.prepare('DELETE FROM chat_messages WHERE customer_id = ?').run(customerId).changes);
/** Đếm một câu trả lời của trợ lý (không lưu nội dung, không danh tính). */
export const bumpChatStat = (db, { day, intent, source, member }) =>
  db.prepare('INSERT INTO chat_stats (day, intent, source, member, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT(day, intent, source, member) DO UPDATE SET count = count + 1').run(day, String(intent).slice(0, 30), String(source).slice(0, 12), member ? 1 : 0);
/** Số câu trả lời trong `days` ngày gần nhất theo ý định, nguồn, và khách có đăng nhập hay không. */
export function chatStats(db, { days = 30, today = new Date() } = {}) {
  const from = new Date(today.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows = db.prepare('SELECT intent, source, member, SUM(count) AS n FROM chat_stats WHERE day >= ? GROUP BY intent, source, member').all(from);
  const total = rows.reduce((a, r) => a + r.n, 0);
  const by = (pick) => rows.reduce((acc, r) => ({ ...acc, [pick(r)]: (acc[pick(r)] ?? 0) + r.n }), {});
  return { days, total, handoff: by((r) => r.intent).handoff ?? 0, byIntent: by((r) => r.intent), bySource: by((r) => r.source), members: rows.filter((r) => r.member).reduce((a, r) => a + r.n, 0) };
}
export const addShare = (db, productId, channel, refCode) => db.prepare('INSERT INTO shares (product_id, channel, ref_code, created_at) VALUES (?, ?, ?, ?)').run(productId, channel, refCode ?? null, nowIso());
export const shareStats = (db) => db.prepare('SELECT channel, COUNT(*) AS n FROM shares GROUP BY channel ORDER BY n DESC').all();
export const addReferral = (db, referrerId, referredId, orderId) => db.prepare('INSERT OR IGNORE INTO referrals (referrer_id, referred_id, order_id, created_at) VALUES (?, ?, ?, ?)').run(referrerId, referredId, orderId, nowIso());
