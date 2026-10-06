// Tài khoản khách hàng: mật khẩu băm bằng scrypt (có sẵn trong Node), phiên đăng nhập lưu trong cơ sở dữ liệu.
//   - Mật khẩu không bao giờ được lưu dạng gốc: chỉ lưu "scrypt$muối$băm". Đăng nhập sai không cho biết email có tồn tại hay không.
//   - Mã phiên là 32 byte ngẫu nhiên gửi cho trình duyệt; cơ sở dữ liệu chỉ giữ SHA-256 của nó, hết hạn sau 30 ngày.
//   - Khách đã từng mua không đăng nhập (mua với tư cách khách) muốn "nhận lại" email của mình phải nhập mã một đơn của email đó,
//     vì hệ thống chưa gửi email xác minh. Khi vận hành thật cần thay bằng mã xác minh gửi qua email.

import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './http.js';
import { customerById, customerByEmail, customerStats, getOrder, setCredentials, upsertCustomer } from './repo.js';
import { nextTier, tierFor } from './services/pricing.js';

const scrypt = promisify(scryptCallback);
const PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 64;
export const SESSION_TTL_MS = 30 * 24 * 3600_000;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(String(password), salt, KEY_LENGTH, PARAMS);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [scheme, saltHex, keyHex] = String(stored ?? '').split('$');
  if (scheme !== 'scrypt' || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scrypt(String(password), Buffer.from(saltHex, 'hex'), expected.length, PARAMS);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Băm giả để thời gian trả lời như nhau dù email có tồn tại hay không.
let dummyHash;
const dummy = () => (dummyHash ??= hashPassword('khong-phai-mat-khau-that'));

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export function createSession(db, customerId, now = Date.now()) {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date(now).toISOString());
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(sha256(token), customerId, new Date(now).toISOString(), new Date(now + SESSION_TTL_MS).toISOString());
  return token;
}

export const bearerToken = (req) => /^Bearer (\S{20,200})$/.exec(req.headers.authorization ?? '')?.[1] ?? null;

/** Khách đang đăng nhập (hàng trong bảng customers) hoặc null nếu không có mã hợp lệ. */
export function customerFromRequest(db, req, now = Date.now()) {
  const token = bearerToken(req);
  if (!token) return null;
  const row = db.prepare('SELECT customer_id, expires_at FROM sessions WHERE token_hash = ?').get(sha256(token));
  if (!row || row.expires_at < new Date(now).toISOString()) return null;
  return customerById(db, row.customer_id);
}

export function requireCustomer(db, req, now = Date.now()) {
  const customer = customerFromRequest(db, req, now);
  if (!customer) throw new HttpError(401, 'unauthorized', 'Bạn cần đăng nhập');
  return customer;
}

export function revokeSession(db, token) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

const checkPassword = (password, email) => {
  const p = String(password ?? '');
  if (p.length < PASSWORD_MIN) throw new HttpError(400, 'weak_password', `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự`);
  if (p.length > PASSWORD_MAX) throw new HttpError(400, 'invalid', `Mật khẩu tối đa ${PASSWORD_MAX} ký tự`);
  if (p.toLowerCase() === email) throw new HttpError(400, 'weak_password', 'Mật khẩu không được trùng với email');
};

/** Tài khoản như giao diện thấy: thông tin giao hàng đã lưu, hạng thành viên, mã giới thiệu. Không có mật khẩu hay mã phiên. */
export function accountView(db, customer) {
  const stats = customerStats(db, customer.email);
  const tier = tierFor(stats.spendVnd);
  return {
    email: customer.email,
    fullName: customer.full_name,
    phone: customer.phone,
    address: customer.address,
    city: customer.city,
    referralCode: customer.referral_code,
    createdAt: customer.created_at,
    tier: { id: tier.id, label: tier.label, rate: tier.rate },
    next: nextTier(stats.spendVnd),
    orders: stats.orders,
    spendVnd: stats.spendVnd,
    referrals: stats.referrals,
  };
}

/** Đăng ký. Email đã có tài khoản: từ chối. Email từng mua với tư cách khách: cần mã đơn để nhận lại. */
export async function register(db, { email, password, fullName, claimOrderId = '' }) {
  checkPassword(password, email);
  if (!fullName) throw new HttpError(400, 'invalid', 'Thiếu họ tên');
  const existing = customerByEmail(db, email);
  if (existing?.password_hash) throw new HttpError(409, 'exists', 'Email này đã có tài khoản. Bạn hãy đăng nhập.');
  if (existing) {
    const order = claimOrderId ? getOrder(db, claimOrderId) : null;
    if (!order || order.customerId !== existing.id) {
      throw new HttpError(409, 'claim_required', 'Email này đã từng đặt hàng. Để nhận lại tài khoản, nhập mã của một đơn bạn đã đặt (dạng ORD-XXXXXX).');
    }
  }
  const customer = existing ?? upsertCustomer(db, { email, fullName });
  setCredentials(db, customer.id, await hashPassword(password), fullName);
  return customerById(db, customer.id);
}

/** Đăng nhập: cùng một thông báo lỗi cho email lạ và mật khẩu sai. */
export async function authenticate(db, { email, password }) {
  const customer = customerByEmail(db, email);
  const ok = await verifyPassword(String(password ?? '').slice(0, PASSWORD_MAX), customer?.password_hash ?? (await dummy()));
  if (!customer?.password_hash || !ok) throw new HttpError(401, 'bad_credentials', 'Email hoặc mật khẩu không đúng');
  return customer;
}
