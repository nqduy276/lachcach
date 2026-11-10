// Kiểm tra dữ liệu khách gửi lên. Quy tắc: không tin số tiền hay tên hàng từ giao diện (máy chủ tự tính lại), chỉ nhận mã sản phẩm và
// số lượng; từ chối mọi trường trông như số thẻ; cắt độ dài và loại ký tự điều khiển.

import { HttpError } from './core.js';

const clean = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export const DEMO_METHODS = ['card', 'wallet', 'paypal', 'vietqr'];
export const LIVE_METHODS = ['cod', 'bank'];
export const PAYMENT_STATES = ['CREATED', 'REQUIRES_ACTION', 'AUTHORIZED', 'CAPTURED', 'SETTLED', 'FAILED', 'CANCELLED'];
export const SHIPPING_IDS = ['standard', 'express'];

const bad = (message) => new HttpError(400, 'invalid', message);

export function validEmail(email) {
  const v = clean(email, 254).toLowerCase();
  return EMAIL.test(v) ? v : '';
}

export function validLines(lines) {
  if (!Array.isArray(lines) || !lines.length) throw bad('Giỏ hàng trống');
  if (lines.length > 30) throw bad('Giỏ hàng có quá nhiều dòng');
  return lines.map((l) => {
    const id = clean(l?.id, 60);
    const qty = Number(l?.qty);
    if (!/^[a-z0-9-]+$/.test(id)) throw bad('Mã sản phẩm không hợp lệ');
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw bad('Số lượng phải từ 1 đến 99');
    return { id, variant: clean(l?.variant, 60), qty };
  });
}

/** Trả về thông tin khách đã làm sạch hoặc ném lỗi 400 nêu rõ trường sai. */
export function validCustomer(c) {
  const email = validEmail(c?.email);
  if (!email) throw bad('Email không hợp lệ');
  const fullName = clean(c?.fullName, 80);
  const phone = clean(c?.phone, 20).replace(/[^\d+]/g, '');
  const address = clean(c?.address, 200);
  const city = clean(c?.city, 80);
  if (!fullName) throw bad('Thiếu họ tên');
  if (phone.replace(/\D/g, '').length < 8) throw bad('Số điện thoại không hợp lệ');
  if (!address) throw bad('Thiếu địa chỉ giao hàng');
  if (!city) throw bad('Thiếu tỉnh hoặc thành phố');
  return { email, fullName, phone, address, city };
}

/**
 * Chế độ bán thật: chỉ nhận thanh toán khi nhận hàng và chuyển khoản; trạng thái do máy chủ quyết định (chờ thu tiền), khách không
 * tự khai là đã thanh toán. Chế độ trình diễn: nhận bốn phương thức mô phỏng cùng trạng thái mà giao diện đã chạy qua.
 */
export function validPayment(p, { live = false } = {}) {
  if (live) {
    if (!LIVE_METHODS.includes(p?.method)) throw bad('Phương thức thanh toán không hợp lệ');
    return { method: p.method, state: 'REQUIRES_ACTION', last4: null };
  }
  if (!DEMO_METHODS.includes(p?.method)) throw bad('Phương thức thanh toán không hợp lệ');
  if (!PAYMENT_STATES.includes(p?.state)) throw bad('Trạng thái thanh toán không hợp lệ');
  // Số thẻ không bao giờ được gửi lên máy chủ của cửa hàng.
  for (const key of Object.keys(p)) if (/pan|cvc|cvv|card_?number|number/i.test(key)) throw bad('Không được gửi số thẻ tới máy chủ cửa hàng');
  const last4 = p.last4 == null || p.last4 === '' ? null : String(p.last4);
  if (last4 !== null && !/^\d{4}$/.test(last4)) throw bad('Bốn số cuối không hợp lệ');
  return { method: p.method, state: p.state, last4 };
}

export function validOrderId(id) {
  const v = clean(id, 40);
  if (!/^[A-Za-z0-9-]{6,40}$/.test(v)) throw bad('Mã đơn không hợp lệ');
  return v;
}

export { clean };
