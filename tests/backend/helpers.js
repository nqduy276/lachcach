// Dùng chung cho các bài kiểm thử máy chủ: chạy máy chủ thật trên cổng ngẫu nhiên với cơ sở dữ liệu trong bộ nhớ, gọi bằng fetch như trình duyệt.
import assert from 'node:assert/strict';

import { createApp } from '#backend/app.js';
import { loadConfig } from '#backend/config.js';
import { openDb } from '#database/connection.js';

export const CUSTOMER = {
  email: 'minh.anh@example.com',
  fullName: 'Nguyễn Minh Anh',
  phone: '0901234567',
  address: '25 Lê Lợi, Quận 1',
  city: 'TP. Hồ Chí Minh',
};

/** Thông tin định danh tối thiểu để cửa hàng bán thật nhận đơn (thiếu thì máy chủ trả 503 `not_ready`). */
export const IDENTITY = {
  legalName: 'Cửa hàng thử',
  address: '12 Lê Lợi, Quận 1, TP. Hồ Chí Minh',
  phone: '0901234567',
  email: 'lienhe@example.com',
  taxId: '0312345678',
};

/**
 * Cửa hàng bán thật: thanh toán khi nhận hàng và chuyển khoản. `hooks` gom các lần gọi webhook.
 * Mặc định đã điền thông tin định danh; truyền `configured: false` để thử cửa hàng mới chưa cấu hình.
 */
export async function startLive({ env = {}, hooks = [], configured = true, ...options } = {}) {
  const fetchFn = async (url, init) => {
    hooks.push({ url, body: JSON.parse(init.body) });
    return { ok: true };
  };
  const s = await start({ config: loadConfig({ STORE_MODE: 'live', ORDER_WEBHOOK_URL: 'https://hooks.example.com/lach-tach', ...env }), fetchFn, ...options });
  if (configured) await s.call('PUT', '/api/admin/settings', IDENTITY, await s.adminHeaders());
  return s;
}

export async function start(options = {}) {
  const db = options.db ?? openDb(':memory:');
  const app = createApp({ db, adminPassword: 'mat-khau-quan-tri-thu', ...options });
  const server = app.server();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // không phải JSON (trang HTML, CSV, tệp)
    }
    return { status: res.status, json, text, headers: res.headers };
  };
  const adminHeaders = async () => ({ authorization: `Bearer ${(await call('POST', '/api/admin/login', { password: 'mat-khau-quan-tri-thu' })).json.token}` });
  return { app, db, base, call, adminHeaders, close: () => new Promise((r) => server.close(r)) };
}

/** Tạo tài khoản khách qua API và trả về tiêu đề đăng nhập. */
export async function signup(s, email = 'minh.anh@example.com', fullName = 'Nguyễn Minh Anh') {
  const r = await s.call('POST', '/api/auth/register', { email, password: 'mat-khau-an-toan', fullName });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return { headers: { authorization: `Bearer ${r.json.token}` }, account: r.json.account };
}

export const order = (id, extra = {}) => ({
  orderId: id,
  lines: [{ id: 'ca-phe-robusta', variant: 'Xay pha phin', qty: 2 }],
  shipping: 'standard',
  customer: CUSTOMER,
  payment: { method: 'cod' },
  ...extra,
});
