// Kho khách hàng: tài khoản, thông tin giao hàng, hạng thành viên và lượt giới thiệu.
// Mọi câu lệnh dùng tham số (không ghép chuỗi từ dữ liệu người dùng) nên không bị chèn SQL.

import { randomBytes } from 'node:crypto';

import { normEmail, nowIso, PAID_LIST } from '../sql.js';

const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const newReferralCode = (db) => {
  for (;;) {
    const bytes = randomBytes(6);
    const code = `LT-${Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')}`;
    if (!db.prepare('SELECT 1 FROM customers WHERE referral_code = ?').get(code)) return code;
  }
};

export const customerByEmail = (db, email) => db.prepare('SELECT * FROM customers WHERE email = ?').get(normEmail(email)) ?? null;
export const customerByCode = (db, code) =>
  db.prepare('SELECT * FROM customers WHERE referral_code = ?').get(
    String(code ?? '')
      .trim()
      .toUpperCase(),
  ) ?? null;

export const customerById = (db, id) => db.prepare('SELECT * FROM customers WHERE id = ?').get(id) ?? null;

/** Đặt (hoặc đổi) mật khẩu đã băm cho tài khoản; kèm họ tên nếu có. */
export function setCredentials(db, id, passwordHash, fullName = null) {
  db.prepare("UPDATE customers SET password_hash = ?, full_name = COALESCE(NULLIF(?, ''), full_name) WHERE id = ?").run(passwordHash, fullName ?? '', id);
}

export const updateProfile = (db, id, { fullName, phone, address, city }) =>
  db.prepare('UPDATE customers SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?').run(fullName, phone, address, city, id);

/** Tạo khách mới hoặc cập nhật thông tin giao hàng của khách cũ (theo email). */
export function upsertCustomer(db, info, { referredBy = null, sample = 0, createdAt = nowIso() } = {}) {
  const email = normEmail(info.email);
  const existing = customerByEmail(db, email);
  if (existing) {
    db.prepare('UPDATE customers SET full_name = ?, phone = ?, address = ?, city = ? WHERE id = ?').run(
      info.fullName ?? existing.full_name,
      info.phone ?? existing.phone,
      info.address ?? existing.address,
      info.city ?? existing.city,
      existing.id,
    );
    return { ...customerByEmail(db, email), isNew: false };
  }
  db.prepare(
    'INSERT INTO customers (email, full_name, phone, address, city, referral_code, referred_by, sample, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(email, info.fullName ?? '', info.phone ?? '', info.address ?? '', info.city ?? '', newReferralCode(db), referredBy, sample, createdAt);
  return { ...customerByEmail(db, email), isNew: true };
}

/** Số đơn đã thanh toán và tổng chi tiêu của một khách: cơ sở để xếp hạng thành viên. */
export function customerStats(db, email) {
  const customer = customerByEmail(db, email);
  if (!customer) return { customer: null, orders: 0, spendVnd: 0, referrals: 0 };
  const row = db
    .prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_vnd), 0) AS spend FROM orders WHERE customer_id = ? AND payment_state IN (${PAID_LIST})`)
    .get(customer.id);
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

export const addReferral = (db, referrerId, referredId, orderId) =>
  db
    .prepare('INSERT OR IGNORE INTO referrals (referrer_id, referred_id, order_id, created_at) VALUES (?, ?, ?, ?)')
    .run(referrerId, referredId, orderId, nowIso());
