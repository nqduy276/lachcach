// Máy chủ Lách Tách: chạy thật trên cổng ngẫu nhiên với cơ sở dữ liệu trong bộ nhớ, gọi bằng fetch như trình duyệt.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createApp } from '#backend/app.js';
import { fold, parseTaste } from '#backend/services/taste-text.js';
import { quote, tierFor } from '#backend/services/pricing.js';
import { openDb } from '#database/connection.js';
import { customerByEmail } from '#database/repositories/index.js';
import { PRODUCTS } from '#shared/data/catalog.js';

const CUSTOMER = { email: 'Minh.Anh@Example.com', fullName: 'Nguyễn Minh Anh', phone: '0901234567', address: '25 Lê Lợi, Quận 1', city: 'TP. Hồ Chí Minh' };
const PAID = { method: 'card', state: 'AUTHORIZED', last4: '4242' };

async function start(options = {}) {
  const app = createApp({ db: openDb(':memory:'), adminPassword: 'mat-khau-thu', ...options });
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
      // không phải JSON (trang HTML, CSV)
    }
    return { status: res.status, json, text, headers: res.headers };
  };
  const login = async () => (await call('POST', '/api/admin/login', { password: 'mat-khau-thu' })).json.token;
  return { app, base, call, login, close: () => new Promise((r) => server.close(r)) };
}

// Tạo tài khoản qua API và trả về tiêu đề đăng nhập. `claimOrderId` để nhận lại email đã từng mua với tư cách khách.
async function signup(s, email = 'minh.anh@example.com', fullName = 'Nguyễn Minh Anh', claimOrderId = '') {
  const r = await s.call('POST', '/api/auth/register', { email, password: 'mat-khau-an-toan', fullName, claimOrderId });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return { token: r.json.token, headers: { authorization: `Bearer ${r.json.token}` }, account: r.json.account };
}

const order = (id, extra = {}) => ({
  orderId: id,
  lines: [{ id: 'ca-phe-robusta', variant: 'Xay pha phin', qty: 2 }],
  shipping: 'standard',
  customer: CUSTOMER,
  payment: PAID,
  ...extra,
});

test('sức khỏe và danh mục: không lộ giá vốn, sản phẩm lấy từ cơ sở dữ liệu', async () => {
  const s = await start();
  try {
    const health = await s.call('GET', '/api/health');
    assert.equal(health.json.ok, true);
    assert.equal(health.json.products, PRODUCTS.length);
    const list = await s.call('GET', '/api/products');
    assert.equal(list.json.products.length, PRODUCTS.length);
    assert.ok(list.json.products.every((p) => !('costVnd' in p)));
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal((await s.call('GET', '/api/products/khong-co')).status, 404);
  } finally {
    await s.close();
  }
});

test('giá cá nhân hóa: ưu đãi chỉ dành cho tài khoản đăng nhập; mã phần trăm và ưu đãi không cộng dồn', async () => {
  const s = await start();
  try {
    const lines = [{ id: 'ca-phe-robusta', qty: 2 }]; // 370.000 ₫, dưới ngưỡng miễn phí giao

    // Khách chưa đăng nhập vẫn mua được nhưng không có ưu đãi cá nhân, và được mời đăng nhập.
    const guest = (await s.call('POST', '/api/quote', { lines, email: 'bat-ky@example.com' })).json.quote;
    assert.equal(guest.personalDiscountVnd, 0);
    assert.equal(guest.personal.loggedIn, false);
    assert.deepEqual(guest.personal.offers, []);
    assert.equal(guest.personal.invite.welcomeRate, 0.05);

    const me = await signup(s);
    const q = (await s.call('POST', '/api/quote', { lines }, me.headers)).json.quote;
    assert.equal(q.subtotalVnd, 370000);
    assert.equal(q.personalDiscountVnd, 18500); // 5% khách mới
    assert.equal(q.shippingVnd, 30000);
    assert.equal(q.totalVnd, 370000 - 18500 + 30000);
    assert.equal(q.personal.offers[0].id, 'welcome');
    assert.equal(q.personal.loggedIn, true);

    // LACHTACH10 giảm 37.000 > 18.500: mã thắng, ưu đãi cá nhân bị bỏ và có ghi chú giải thích.
    const withCode = (await s.call('POST', '/api/quote', { lines, promo: 'lachtach10' }, me.headers)).json.quote;
    assert.equal(withCode.discountVnd, 37000);
    assert.equal(withCode.personalDiscountVnd, 0);
    assert.ok(withCode.personal.notes.some((n) => n.includes('LACHTACH10')));

    // FREESHIP cộng dồn được với ưu đãi cá nhân.
    const free = (await s.call('POST', '/api/quote', { lines, promo: 'FREESHIP' }, me.headers)).json.quote;
    assert.equal(free.shippingVnd, 0);
    assert.equal(free.personalDiscountVnd, 18500);

    // Mã đăng nhập sai hoặc hết hạn thì coi như khách vãng lai, không lỗi.
    const stale = (await s.call('POST', '/api/quote', { lines }, { authorization: `Bearer ${'0'.repeat(64)}` })).json.quote;
    assert.equal(stale.personal.loggedIn, false);

    assert.equal((await s.call('POST', '/api/quote', { lines: [] })).status, 400);
    assert.equal((await s.call('POST', '/api/quote', { lines: [{ id: 'x; drop table', qty: 1 }] })).status, 400);
  } finally {
    await s.close();
  }
});

test('đơn hàng: máy chủ tự tính tiền, trừ tồn kho, lưu khách, chặn trùng và hết hàng', async () => {
  const s = await start();
  try {
    // Mua với tư cách khách: không có ưu đãi cá nhân, không có hạng hay mã giới thiệu.
    const first = await s.call('POST', '/api/orders', order('ORD-AAA111', { total: 1, priceVnd: 1 })); // số tiền khách gửi bị bỏ qua
    assert.equal(first.status, 201);
    assert.equal(first.json.order.pricing.subtotalVnd, 370000);
    assert.equal(first.json.order.pricing.totalVnd, 400000);
    assert.equal(first.json.customer.loggedIn, false);
    assert.ok(!('referralCode' in first.json.customer));

    const stock = (await s.call('GET', '/api/products/ca-phe-robusta')).json.product.stock;
    assert.equal(stock, 118);

    // Gửi lại cùng mã đơn: không tạo đơn thứ hai, không trừ kho lần nữa.
    const again = await s.call('POST', '/api/orders', order('ORD-AAA111'));
    assert.equal(again.status, 200);
    assert.equal(again.json.duplicate, true);
    assert.equal((await s.call('GET', '/api/products/ca-phe-robusta')).json.product.stock, 118);

    // Khách đã mua nhận lại tài khoản bằng mã đơn: không còn "chào bạn mới"; email viết hoa thường khác nhau vẫn là một khách.
    const me = await signup(s, 'MINH.ANH@example.com', 'Minh Anh', 'ORD-AAA111');
    const q2 = (await s.call('POST', '/api/quote', { lines: [{ id: 'ca-phe-robusta', qty: 1 }] }, me.headers)).json.quote;
    assert.equal(q2.personalDiscountVnd, 0);
    assert.equal(q2.personal.orders, 1);

    // Đơn của tài khoản đăng nhập: gắn vào tài khoản dù ô email gõ gì, có hạng và mã giới thiệu.
    const mine = await s.call('POST', '/api/orders', order('ORD-AAA222', { customer: { ...CUSTOMER, email: 'nguoi.khac@example.com' } }), me.headers);
    assert.equal(mine.status, 201);
    assert.equal(mine.json.order.customer.email, 'minh.anh@example.com');
    assert.equal(mine.json.customer.loggedIn, true);
    assert.match(mine.json.customer.referralCode, /^LT-[A-Z0-9]{6}$/);
    assert.equal(mine.json.customer.tier.id, 'thanh-vien');

    // Email đã có tài khoản mà không đăng nhập: không đặt được (tránh gắn đơn vào tài khoản người khác).
    const blocked = await s.call('POST', '/api/orders', order('ORD-AAA333'));
    assert.equal(blocked.status, 401);
    assert.equal(blocked.json.error.code, 'login_required');

    // Hết hàng và dữ liệu sai.
    const tooMany = await s.call(
      'POST',
      '/api/orders',
      order('ORD-BBB222', {
        lines: [
          { id: 'ca-phe-robusta', qty: 99 },
          { id: 'ca-phe-robusta', variant: 'x', qty: 99 },
        ],
        customer: { ...CUSTOMER, email: 'khach.moi@example.com' },
      }),
    );
    assert.equal(tooMany.status, 409);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-CCC333', { customer: { ...CUSTOMER, email: 'khong-phai-email' } }))).status, 400);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-DDD444', { payment: { ...PAID, pan: '4242424242424242' } }), me.headers)).status, 400);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-EEE555', { payment: { method: 'bitcoin', state: 'AUTHORIZED' } }), me.headers)).status, 400);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-FFF666', { lines: [{ id: 'khong-co', qty: 1 }] }), me.headers)).status, 409);

    // Cơ sở dữ liệu không chứa số thẻ: chỉ bốn số cuối.
    const row = s.app.db.prepare('SELECT card_last4, payload FROM orders WHERE id = ?').get('ORD-AAA111');
    assert.equal(row.card_last4, '4242');
    assert.ok(!/4242424242424242/.test(row.payload));
  } finally {
    await s.close();
  }
});

test('tra đơn: chỉ chủ đơn (đúng email, hoặc đang đăng nhập đúng tài khoản) xem được', async () => {
  const s = await start();
  try {
    await s.call('POST', '/api/orders', order('ORD-LOOK01'));
    const ok = await s.call('GET', '/api/orders/ORD-LOOK01?email=minh.anh@example.com');
    assert.equal(ok.status, 200);
    assert.equal(ok.json.order.id, 'ORD-LOOK01');
    assert.ok(!('customerId' in ok.json.order));
    assert.equal((await s.call('GET', '/api/orders/ORD-LOOK01?email=nguoi.la@example.com')).status, 404);
    assert.equal((await s.call('GET', '/api/orders/ORD-LOOK01')).status, 404);

    const me = await signup(s, 'minh.anh@example.com', 'Minh Anh', 'ORD-LOOK01');
    assert.equal((await s.call('GET', '/api/orders/ORD-LOOK01', undefined, me.headers)).status, 200); // chủ đơn không cần gõ email
    const other = await signup(s, 'nguoi.la@example.com', 'Người lạ');
    assert.equal((await s.call('GET', '/api/orders/ORD-LOOK01', undefined, other.headers)).status, 404);
    assert.equal((await s.call('GET', '/api/orders/ORD-LOOK01?email=minh.anh@example.com', undefined, other.headers)).status, 404); // đang đăng nhập tài khoản khác thì email gõ vào không có tác dụng

    const mine = await s.call('GET', '/api/auth/orders', undefined, me.headers);
    assert.equal(mine.json.orders.length, 1);
    assert.equal(mine.json.orders[0].id, 'ORD-LOOK01');
    assert.equal((await s.call('GET', '/api/auth/orders', undefined, other.headers)).json.orders.length, 0);
  } finally {
    await s.close();
  }
});

test('hạng thành viên và chốt chặn giá: không vượt 12% hay 150.000 ₫, không thấp hơn giá vốn cộng 10%', async () => {
  const db = openDb(':memory:');
  const app = createApp({ db });
  assert.equal(tierFor(0).id, 'thanh-vien');
  assert.equal(tierFor(1_000_000).id, 'bac');
  assert.equal(tierFor(3_000_000).id, 'vang');

  // Khách đã chi 3,2 triệu: hạng Vàng 5% nhưng tối đa 100.000 ₫ một đơn.
  const first = await new Promise((resolve) => {
    const server = app.server();
    server.listen(0, '127.0.0.1', async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const post = (path, body) =>
        fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      await post('/api/orders', { orderId: 'ORD-GOLD01', lines: [{ id: 'tra-shan-tuyet', qty: 8 }], customer: CUSTOMER, payment: PAID }); // 8 x 390.000 = 3.120.000
      resolve({ server });
    });
  });
  first.server.close();
  const account = customerByEmail(db, CUSTOMER.email);
  const big = quote(db, { lines: [{ id: 'bo-am-chen', qty: 4 }], account }); // 4 x 860.000 = 3.440.000
  assert.equal(big.personal.tier.id, 'vang');
  assert.equal(big.personalDiscountVnd, 100000); // 5% của 3.440.000 là 172.000, bị chặn ở 100.000

  // Không có tài khoản thì không có hạng, dù email có lịch sử mua.
  assert.equal(quote(db, { lines: [{ id: 'bo-am-chen', qty: 4 }] }).personalDiscountVnd, 0);

  // Giá vốn cộng 10% là sàn: món giá 100.000 ₫, vốn 95.000 ₫ thì sàn là 104.500 ₫, không còn chỗ giảm.
  db.prepare('UPDATE products SET price_vnd = 100000, cost_vnd = 95000 WHERE id = ?').run('phin-inox');
  db.prepare("UPDATE products SET data = json_set(data, '$.priceVnd', 100000, '$.costVnd', 95000) WHERE id = 'phin-inox'").run();
  const floored = quote(db, { lines: [{ id: 'phin-inox', qty: 1 }], account });
  assert.equal(floored.personalDiscountVnd, 0);
  assert.ok(floored.personal.notes.some((n) => n.includes('giá vốn')));
});

test('giới thiệu bạn bè: mã hợp lệ giảm 30.000 ₫ cho đơn đầu của tài khoản mới, mã của chính mình không dùng được', async () => {
  const s = await start();
  try {
    const a = await signup(s);
    const aOrder = await s.call('POST', '/api/orders', order('ORD-REFA01'), a.headers);
    const code = aOrder.json.customer.referralCode;
    assert.equal(a.account.referralCode, code);
    const lines = [{ id: 'ca-phe-robusta', qty: 2 }];

    const friend = await signup(s, 'ban@example.com', 'Bạn của Minh Anh');
    const q = (await s.call('POST', '/api/quote', { lines, ref: code }, friend.headers)).json.quote;
    assert.ok(q.personal.offers.some((o) => o.id === 'referral' && o.vnd > 0));
    assert.equal(q.personalDiscountVnd, 44400); // 18.500 + 30.000 = 48.500 nhưng bị chặn ở 12% của 370.000
    const self = (await s.call('POST', '/api/quote', { lines, ref: code }, a.headers)).json.quote;
    assert.ok(!self.personal.offers.some((o) => o.id === 'referral'));
    // Khách vãng lai dùng mã giới thiệu: không có ưu đãi (cần tài khoản).
    assert.ok(!(await s.call('POST', '/api/quote', { lines, ref: code })).json.quote.personal.offers.some((o) => o.id === 'referral'));

    const b = await s.call('POST', '/api/orders', order('ORD-REFB02', { ref: code }), friend.headers);
    assert.equal(b.status, 201);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, a.headers)).json.account.referrals, 1);
  } finally {
    await s.close();
  }
});

test('tài khoản: đăng ký, đăng nhập, nhận lại email đã mua, đăng xuất, mật khẩu không lộ', async () => {
  let clock = Date.parse('2026-10-06T08:00:00Z');
  const s = await start({ now: () => new Date(clock) });
  try {
    const email = 'lan.huong@example.com';
    const reg = (body) => s.call('POST', '/api/auth/register', body);
    assert.equal((await reg({ email: 'khong-phai-email', password: 'mat-khau-an-toan', fullName: 'A' })).status, 400);
    assert.equal((await reg({ email, password: 'ngan', fullName: 'Lan Hương' })).json.error.code, 'weak_password');
    assert.equal((await reg({ email, password: email, fullName: 'Lan Hương' })).json.error.code, 'weak_password');
    assert.equal((await reg({ email, password: 'mat-khau-an-toan', fullName: '' })).status, 400);

    const ok = await reg({ email: 'Lan.Huong@Example.com', password: 'mat-khau-an-toan', fullName: 'Lan Hương' });
    assert.equal(ok.status, 201);
    assert.match(ok.json.token, /^[0-9a-f]{64}$/);
    assert.equal(ok.json.account.email, email);
    assert.equal(ok.json.account.tier.id, 'thanh-vien');
    assert.ok(!JSON.stringify(ok.json).includes('mat-khau-an-toan'));
    assert.ok(!('password_hash' in ok.json.account) && !('passwordHash' in ok.json.account));

    // Cơ sở dữ liệu chỉ có bản băm; mã phiên chỉ lưu bản băm SHA-256.
    const row = s.app.db.prepare('SELECT password_hash FROM customers WHERE email = ?').get(email);
    assert.match(row.password_hash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    assert.equal(s.app.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?').get(ok.json.token).n, 0);

    // Trùng email thì từ chối; email lạ và mật khẩu sai trả cùng một thông báo.
    assert.equal((await reg({ email, password: 'mat-khau-an-toan', fullName: 'Lan Hương' })).json.error.code, 'exists');
    const wrong = await s.call('POST', '/api/auth/login', { email, password: 'sai-mat-khau-ne' });
    const unknown = await s.call('POST', '/api/auth/login', { email: 'khong-co@example.com', password: 'sai-mat-khau-ne' });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.json, unknown.json);
    assert.equal((await s.call('GET', '/api/auth/me')).status, 401);

    const login = await s.call('POST', '/api/auth/login', { email: email.toUpperCase(), password: 'mat-khau-an-toan' });
    assert.equal(login.status, 200);
    const headers = { authorization: `Bearer ${login.json.token}` };
    assert.equal((await s.call('GET', '/api/auth/me', undefined, headers)).json.account.fullName, 'Lan Hương');

    // Sửa thông tin giao hàng.
    const saved = await s.call('PATCH', '/api/auth/me', { phone: '0912 345 678', address: '8 Trần Phú', city: 'Đà Nẵng' }, headers);
    assert.equal(saved.json.account.phone, '0912345678');
    assert.equal((await s.call('PATCH', '/api/auth/me', { phone: '12' }, headers)).status, 400);

    // Email từng mua với tư cách khách: cần mã đơn của chính email đó mới nhận lại được.
    await s.call('POST', '/api/orders', order('ORD-GUEST1', { customer: { ...CUSTOMER, email: 'khach.cu@example.com' } }));
    await s.call('POST', '/api/orders', order('ORD-OTHER1', { customer: { ...CUSTOMER, email: 'nguoi.khac@example.com' } }));
    assert.equal((await reg({ email: 'khach.cu@example.com', password: 'mat-khau-an-toan', fullName: 'Khách cũ' })).json.error.code, 'claim_required');
    assert.equal((await reg({ email: 'khach.cu@example.com', password: 'mat-khau-an-toan', fullName: 'Khách cũ', claimOrderId: 'ORD-OTHER1' })).status, 409); // mã đơn của người khác
    assert.equal((await reg({ email: 'khach.cu@example.com', password: 'mat-khau-an-toan', fullName: 'Khách cũ', claimOrderId: 'ORD-NOPE00' })).status, 409);
    const claimed = await reg({ email: 'khach.cu@example.com', password: 'mat-khau-an-toan', fullName: 'Khách cũ', claimOrderId: 'ORD-GUEST1' });
    assert.equal(claimed.status, 201);
    assert.equal(claimed.json.account.orders, 1);

    // Quản trị không thấy mật khẩu hay mã phiên.
    const admin = { authorization: `Bearer ${await s.login()}` };
    const list = await s.call('GET', '/api/admin/customers', undefined, admin);
    assert.ok(!/scrypt|password|token/i.test(JSON.stringify(list.json)));

    // Đăng xuất thu hồi mã; mã hết hạn sau 30 ngày.
    assert.equal((await s.call('POST', '/api/auth/logout', {}, headers)).status, 200);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, headers)).status, 401);
    const again = await s.call('POST', '/api/auth/login', { email, password: 'mat-khau-an-toan' });
    clock += 31 * 24 * 3600_000;
    assert.equal((await s.call('GET', '/api/auth/me', undefined, { authorization: `Bearer ${again.json.token}` })).status, 401);
  } finally {
    await s.close();
  }
});

test('tài khoản: thử sai mật khẩu nhiều lần thì bị khóa tạm, kiểm tra email có tài khoản chưa', async () => {
  const s = await start();
  try {
    await signup(s, 'khoa.thu@example.com', 'Khóa Thử');
    assert.equal((await s.call('POST', '/api/auth/email-status', { email: 'khoa.thu@example.com' })).json.hasAccount, true);
    assert.equal((await s.call('POST', '/api/auth/email-status', { email: 'chua-co@example.com' })).json.hasAccount, false);
    assert.equal((await s.call('POST', '/api/auth/email-status', { email: 'xyz' })).status, 400);
    let last;
    for (let i = 0; i < 11; i++) last = await s.call('POST', '/api/auth/login', { email: 'khoa.thu@example.com', password: `sai-${i}-sai-sai` });
    assert.equal(last.status, 429);
    // Khóa theo email: người khác vẫn đăng nhập được tài khoản của mình
    await signup(s, 'khac@example.com', 'Người khác');
    assert.equal((await s.call('POST', '/api/auth/login', { email: 'khac@example.com', password: 'mat-khau-an-toan' })).status, 200);
  } finally {
    await s.close();
  }
});

test('quản trị: cần mật khẩu, đổi trạng thái đơn theo máy trạng thái, sửa sản phẩm', async () => {
  const s = await start();
  try {
    assert.equal((await s.call('GET', '/api/admin/data')).status, 401);
    assert.equal((await s.call('POST', '/api/admin/login', { password: 'sai' })).status, 401);
    const token = await s.login();
    const auth = { authorization: `Bearer ${token}` };
    assert.equal((await s.call('GET', '/api/admin/data', undefined, { authorization: 'Bearer gia-mao' })).status, 401);

    await s.call('POST', '/api/orders', order('ORD-ADM001'));
    const data = await s.call('GET', '/api/admin/data', undefined, auth);
    assert.equal(data.json.orders.length, 1);
    assert.equal(data.json.customers[0].orders, 1);

    const captured = await s.call('PATCH', '/api/admin/orders/ORD-ADM001', { action: 'capture' }, auth);
    assert.equal(captured.json.order.payment.state, 'CAPTURED');
    assert.equal(captured.json.order.fulfillment, 'shipped');
    const settled = await s.call('PATCH', '/api/admin/orders/ORD-ADM001', { action: 'settle' }, auth);
    assert.equal(settled.json.order.payment.state, 'SETTLED');
    assert.equal(settled.json.order.fulfillment, 'delivered');
    assert.equal((await s.call('PATCH', '/api/admin/orders/ORD-ADM001', { action: 'capture' }, auth)).status, 409);
    assert.equal((await s.call('PATCH', '/api/admin/orders/ORD-ADM001', { action: 'lam-gi-do' }, auth)).status, 400);

    const put = await s.call('PUT', '/api/admin/products/ca-phe-arabica', { priceVnd: 170000, stock: 5 }, auth);
    assert.equal(put.json.product.priceVnd, 170000);
    assert.equal((await s.call('GET', '/api/products/ca-phe-arabica')).json.product.priceVnd, 170000);
    assert.equal((await s.call('PUT', '/api/admin/products/ca-phe-arabica', { priceVnd: -5 }, auth)).status, 400);
    const created = await s.call(
      'POST',
      '/api/admin/products',
      { id: 'tra-moi', name: 'Trà mới', category: 'tra', priceVnd: 99000, costVnd: 40000, stock: 10 },
      auth,
    );
    assert.equal(created.status, 201);
    assert.equal((await s.call('DELETE', '/api/admin/products/tra-moi', undefined, auth)).status, 200);
    await s.call('POST', '/api/admin/logout', {}, auth);
    assert.equal((await s.call('GET', '/api/admin/data', undefined, auth)).status, 401);
  } finally {
    await s.close();
  }
});

test('gợi ý: món hay mua kèm lấy từ đơn thật khi đủ dữ liệu, gợi ý theo gu có điểm và lý do', async () => {
  const s = await start();
  try {
    // Chưa có đơn: dùng cặp món cố định.
    const rule = (await s.call('GET', '/api/recommend/also-bought/ca-phe-robusta')).json;
    assert.equal(rule.source, 'rule');
    assert.ok(rule.items.length > 0);

    // 6 đơn có Robusta, 5 trong đó có phin inox: độ tin cậy 5/6.
    for (let i = 0; i < 6; i++) {
      const lines =
        i < 5
          ? [
              { id: 'ca-phe-robusta', qty: 1 },
              { id: 'phin-inox', qty: 1 },
            ]
          : [{ id: 'ca-phe-robusta', qty: 1 }];
      await s.call('POST', '/api/orders', order(`ORD-CF00${i}`, { lines, customer: { ...CUSTOMER, email: `khach${i}@example.com` } }));
    }
    const co = (await s.call('GET', '/api/recommend/also-bought/ca-phe-robusta')).json;
    assert.equal(co.source, 'orders');
    assert.equal(co.items[0].id, 'phin-inox');
    assert.equal(co.items[0].confidence, 0.83);

    // Khách đăng nhập (nhận lại email đã mua bằng mã đơn) được cộng điểm theo những món từng mua.
    const buyer = await signup(s, 'khach0@example.com', 'Khách số 0', 'ORD-CF000');
    const taste = (await s.call('POST', '/api/recommend/taste', { prefs: { kind: 'ca-phe', body: 5, edge: 1 } }, buyer.headers)).json;
    assert.ok(taste.items.length > 0 && taste.items.length <= 3);
    assert.equal(taste.items[0].id, 'ca-phe-robusta');
    assert.ok(taste.items[0].reasons.length > 0);
    assert.ok(taste.items.every((p) => p.category === 'ca-phe'));
    assert.equal(taste.personalized, true);
    // Chỉ điền email vào thân yêu cầu thì không được coi là khách đó (tránh dò lịch sử mua của người khác).
    assert.equal((await s.call('POST', '/api/recommend/taste', { prefs: { kind: 'ca-phe' }, email: 'khach1@example.com' })).json.personalized, false);
  } finally {
    await s.close();
  }
});

test('trợ lý: hiểu tiếng Việt có và không dấu, gợi ý theo gu, báo phí giao, tra đơn đúng chủ, chuyển người thật', async () => {
  assert.equal(fold('Cà phê ĐẬM, đắng'), 'ca phe dam, dang');
  assert.deepEqual(parseTaste('cà phê đậm dưới 200k'), { kind: 'ca-phe', body: 5, maxPriceVnd: 200000 });

  const s = await start();
  try {
    const chat = (message, extra = {}) => s.call('POST', '/api/chat', { message, ...extra }).then((r) => r.json);
    const rec = await chat('Gợi ý giúp mình cà phê đậm dưới 200k');
    assert.equal(rec.intent, 'recommend');
    assert.ok(rec.cards.length > 0 && rec.cards.every((c) => c.priceVnd <= 200000));
    const ship = await chat('phi giao hang bao nhieu?');
    assert.equal(ship.intent, 'shipping');
    assert.match(ship.reply, /30\.000/);
    assert.match(ship.reply, /400\.000/);
    assert.equal((await chat('Các cách thanh toán')).intent, 'payment');
    assert.equal((await chat('xin chào')).intent, 'greeting');
    assert.equal((await chat('Robusta Buôn Ma Thuột giá bao nhiêu')).intent, 'product');
    assert.equal((await chat('cách pha phin')).intent, 'brew');
    assert.equal((await chat('tôi muốn gặp nhân viên')).handoff, true);
    assert.equal((await chat('asdfgh qwerty')).intent, 'fallback');

    await s.call('POST', '/api/orders', order('ORD-CHAT01'));
    assert.equal((await chat('Kiểm tra đơn ORD-CHAT01')).intent, 'order-ask');
    const wrong = await chat('đơn ORD-CHAT01 email nguoi.la@example.com');
    assert.equal(wrong.intent, 'order-notfound');
    const right = await chat('đơn ORD-CHAT01 email minh.anh@example.com');
    assert.equal(right.intent, 'order-status');
    assert.match(right.reply, /ORD-CHAT01/);
    assert.equal(right.source, 'rules');

    // Đã đăng nhập thì không cần gõ email; email trong thân yêu cầu không được coi là khách đó (không lộ hạng của người khác).
    const me = await signup(s, 'minh.anh@example.com', 'Minh Anh', 'ORD-CHAT01');
    const viaAccount = await s.call('POST', '/api/chat', { message: 'kiểm tra đơn ORD-CHAT01' }, me.headers).then((r) => r.json);
    assert.equal(viaAccount.intent, 'order-status');
    const promo = await chat('mã giảm giá', { email: 'minh.anh@example.com' });
    assert.match(promo.reply, /Đăng nhập/);

    assert.equal((await s.call('POST', '/api/chat', { message: '   ' })).status, 400);
  } finally {
    await s.close();
  }
});

test('lịch sử trò chuyện: chỉ lưu cho khách đã đăng nhập và theo từng tài khoản; khách chưa đăng nhập không để lại tin nào', async () => {
  const db = openDb(':memory:');
  let clock = Date.parse('2026-10-06T10:00:00Z');
  const s = await start({ db, now: () => new Date(clock), chat: { chatKeepPerCustomer: 4, chatRetentionDays: 7 } });
  const stored = () => db.prepare('SELECT COUNT(*) AS n FROM chat_messages').get().n;
  const storedFor = (email) =>
    db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE customer_id = (SELECT id FROM customers WHERE email = ?)').get(email).n;
  try {
    assert.equal((await s.call('GET', '/api/health')).json.chat.retentionDays, 7);

    // Khách chưa đăng nhập: trả lời được, nối tiếp được nhờ `context` do trình duyệt gửi, nhưng không có dòng nào trong cơ sở dữ liệu.
    const guest = (
      await s.call('POST', '/api/chat', {
        message: 'phí giao hàng bao nhiêu',
        context: [{ role: 'user', text: 'chào' }, { role: 'bot', text: 'Chào bạn' }, { role: 'x', text: 1 }, null],
      })
    ).json;
    assert.equal(guest.intent, 'shipping');
    assert.equal(guest.saved, false);
    assert.equal((await s.call('POST', '/api/chat', { message: 'xin chào' })).json.intent, 'greeting');
    assert.equal(stored(), 0);
    const guestHistory = (await s.call('GET', '/api/chat/history?session=phien-bat-ky')).json;
    assert.deepEqual(guestHistory.messages, []);
    assert.equal(guestHistory.saved, false);
    assert.equal((await s.call('DELETE', '/api/chat/history')).status, 401);
    // Số đếm ẩn danh vẫn có (không nội dung, không danh tính).
    assert.deepEqual(
      db
        .prepare('SELECT intent, member, count FROM chat_stats ORDER BY intent')
        .all()
        .map((r) => ({ ...r })),
      [
        { intent: 'greeting', member: 0, count: 1 },
        { intent: 'shipping', member: 0, count: 1 },
      ],
    );

    // Khách đã đăng nhập: được gọi tên, lịch sử gắn với tài khoản và đọc lại được.
    const anh = await signup(s, 'anh@example.com', 'Nguyễn Minh Anh');
    const hello = (await s.call('POST', '/api/chat', { message: 'xin chào' }, anh.headers)).json;
    assert.match(hello.reply, /^Chào Anh,/);
    assert.equal(hello.saved, true);
    const mine = (await s.call('GET', '/api/chat/history', undefined, anh.headers)).json;
    assert.equal(mine.saved, true);
    assert.equal(mine.retentionDays, 7);
    assert.deepEqual(
      mine.messages.map((m) => m.role),
      ['user', 'bot'],
    );
    assert.equal(mine.messages[0].text, 'xin chào');

    // Email và số điện thoại gõ vào bị che trước khi lưu.
    await s.call('POST', '/api/chat', { message: 'gọi 0912345678 hoặc mail lan@example.com nhé' }, anh.headers);
    const texts = db
      .prepare('SELECT text FROM chat_messages WHERE role = ?')
      .all('user')
      .map((r) => r.text)
      .join('\n');
    assert.ok(!/0912345678|lan@example/.test(texts));
    assert.match(texts, /\[số điện thoại\]/);
    assert.match(texts, /\[email\]/);

    // Người khác không đọc được, không xóa được lịch sử của mình.
    const binh = await signup(s, 'binh@example.com', 'Trần Bình');
    await s.call('POST', '/api/chat', { message: 'mã giảm giá' }, binh.headers);
    assert.deepEqual(
      (await s.call('GET', '/api/chat/history', undefined, binh.headers)).json.messages.map((m) => m.role),
      ['user', 'bot'],
    );
    assert.ok(!(await s.call('GET', '/api/chat/history', undefined, binh.headers)).text.includes('xin chào'));

    // Mỗi người giữ tối đa 4 tin (mới nhất): tin cũ bị cắt ngay lúc ghi.
    for (const m of ['phí giao hàng', 'các cách thanh toán', 'cách pha phin']) await s.call('POST', '/api/chat', { message: m }, anh.headers);
    const rows = db
      .prepare('SELECT role, text FROM chat_messages WHERE customer_id = (SELECT id FROM customers WHERE email = ?) ORDER BY id')
      .all('anh@example.com');
    assert.equal(rows.length, 4);
    assert.equal(rows.at(-2).text, 'cách pha phin');
    assert.equal(storedFor('binh@example.com'), 2);

    // Tin quá hạn lưu không hiện ra dù lượt dọn nền chưa chạy tới.
    clock += 8 * 86_400_000;
    assert.deepEqual((await s.call('GET', '/api/chat/history', undefined, anh.headers)).json.messages, []);
    assert.equal(stored(), 6);
    await s.call('POST', '/api/chat', { message: 'xin chào' }, anh.headers);
    assert.equal((await s.call('GET', '/api/chat/history', undefined, anh.headers)).json.messages.length, 2);

    // Khách tự xóa lịch sử của mình, không đụng tới người khác.
    assert.equal((await s.call('DELETE', '/api/chat/history', undefined, anh.headers)).json.deleted >= 2, true);
    assert.deepEqual((await s.call('GET', '/api/chat/history', undefined, anh.headers)).json.messages, []);
    assert.equal(storedFor('binh@example.com'), 2);

    // Đã đăng nhập thì xem được đơn của chính mình mà không cần gõ mã đơn và email; khách chưa đăng nhập được mời đăng nhập.
    await s.call('POST', '/api/orders', order('ORD-MINE01', { customer: { ...CUSTOMER, email: 'anh@example.com' } }), anh.headers);
    const mineOrders = (await s.call('POST', '/api/chat', { message: 'đơn của tôi đâu rồi' }, anh.headers)).json;
    assert.equal(mineOrders.intent, 'my-orders');
    assert.match(mineOrders.reply, /ORD-MINE01/);
    const guestOrders = (await s.call('POST', '/api/chat', { message: 'đơn của tôi đâu rồi' })).json;
    assert.equal(guestOrders.intent, 'order-ask');
    assert.match(guestOrders.reply, /Đăng nhập/);
    assert.ok(!guestOrders.reply.includes('ORD-MINE01'));

    // Quản trị thấy số đếm ẩn danh của trợ lý.
    const stats = (await s.call('GET', '/api/admin/analytics?days=30', undefined, { authorization: `Bearer ${await s.login()}` })).json.chat;
    assert.ok(stats.total >= 10 && stats.members > 0 && stats.byIntent.greeting >= 3);
  } finally {
    await s.close();
  }
});

test('mạng xã hội: trang chia sẻ có thẻ Open Graph, thoát ký tự HTML, danh mục CSV và JSON', async () => {
  const s = await start({ publicUrl: 'https://lachtach.example' });
  try {
    const page = await s.call('GET', '/share/ca-phe-robusta?ref=LT-ABC234');
    assert.equal(page.status, 200);
    assert.match(page.text, /property="og:title" content="Robusta Buôn Ma Thuột · Lách Tách"/);
    // Ảnh xem trước là ảnh đầu của sản phẩm; sản phẩm chưa có ảnh thì dùng ảnh thương hiệu (tệp có thật trong public/brand).
    assert.ok(page.text.includes(`og:image" content="https://lachtach.example/${PRODUCTS.find((p) => p.id === 'ca-phe-robusta').photos[0].src}"`));
    assert.ok(existsSync(new URL('../../frontend/public/brand/og-lach-tach.png', import.meta.url)));
    assert.match(page.text, /#\/san-pham\/ca-phe-robusta\?ref=LT-ABC234/);
    // Mã giới thiệu sai định dạng bị bỏ, không thể chèn mã vào trang.
    const evil = await s.call('GET', '/share/ca-phe-robusta?ref=%22%3E%3Cscript%3Ealert(1)%3C/script%3E');
    assert.ok(!evil.text.includes('alert(1)'));
    assert.equal((await s.call('GET', '/share/khong-co')).status, 404);

    const token = await s.login();
    await s.call('PUT', '/api/admin/products/ca-phe-robusta', { name: 'Robusta "Đặc biệt" <b>', stock: 10 }, { authorization: `Bearer ${token}` });
    const xss = await s.call('GET', '/share/ca-phe-robusta');
    assert.ok(!xss.text.includes('<b>'));
    assert.match(xss.text, /&lt;b&gt;/);

    const csv = await s.call('GET', '/api/feeds/facebook.csv');
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.equal(csv.text.trim().split('\r\n').length, PRODUCTS.length + 1); // tiêu đề và từng sản phẩm
    assert.match(csv.text, /"in stock","new","\d+ VND","https:\/\/lachtach\.example\/share\//);
    const json = await s.call('GET', '/api/feeds/products.json');
    assert.equal(json.json.items.length, PRODUCTS.length);

    assert.equal((await s.call('POST', '/api/share', { productId: 'ca-phe-robusta', channel: 'facebook' })).status, 200);
    assert.equal((await s.call('POST', '/api/share', { productId: 'khong-co', channel: 'facebook' })).status, 404);
  } finally {
    await s.close();
  }
});

test('phân tích: số đếm hành vi, đơn thật và dữ liệu mẫu cho dashboard, xóa mẫu không đụng dữ liệu thật', async () => {
  const s = await start();
  try {
    const token = await s.login();
    const auth = { authorization: `Bearer ${token}` };
    await s.call('POST', '/api/events', { name: 'view', count: 3 });
    assert.equal((await s.call('POST', '/api/events', { name: 'khong-co' })).status, 400);
    await s.call('POST', '/api/orders', order('ORD-REAL01'));

    const real = (await s.call('GET', '/api/admin/analytics?days=7', undefined, auth)).json;
    assert.equal(real.orders, 1);
    assert.equal(real.grossVnd, 400000); // khách vãng lai: không có ưu đãi cá nhân
    assert.equal(real.funnel.view, 3);
    assert.equal(real.customers.buyers, 1);

    const seeded = (await s.call('POST', '/api/admin/demo', {}, auth)).json;
    assert.ok(seeded.orders > 300);
    const withDemo = (await s.call('GET', '/api/admin/analytics?days=30', undefined, auth)).json;
    assert.ok(withDemo.orders > 100);
    assert.ok(withDemo.byDay.length === 30);
    assert.ok(Object.keys(withDemo.byMethod).length >= 3);
    assert.ok(withDemo.customers.total > 50);

    const cleared = (await s.call('DELETE', '/api/admin/demo', undefined, auth)).json;
    assert.equal(cleared.orders, seeded.orders);
    const after = (await s.call('GET', '/api/admin/analytics?days=7', undefined, auth)).json;
    assert.equal(after.orders, 1);
    assert.equal(after.funnel.view, 3);
  } finally {
    await s.close();
  }
});

test('an toàn: giới hạn tần suất, thân yêu cầu quá lớn, đường dẫn tĩnh không thoát khỏi thư mục', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lachtach-'));
  writeFileSync(join(dir, 'index.html'), '<h1>Trang chủ thử</h1>');
  writeFileSync(join(tmpdir(), 'bi-mat.txt'), 'không được đọc');
  const s = await start({ publicDir: dir });
  try {
    const home = await s.call('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.text, /Trang chủ thử/);
    const escape = await s.call('GET', '/..%2f..%2fbi-mat.txt');
    assert.notEqual(escape.status, 200);
    assert.ok(!escape.text.includes('không được đọc'));
    assert.equal((await s.call('GET', '/api/khong-co')).status, 404);

    const huge = await s.call('POST', '/api/chat', { message: 'x'.repeat(200_000) });
    assert.equal(huge.status, 413);

    let last;
    for (let i = 0; i < 9; i++) last = await s.call('POST', '/api/admin/login', { password: `sai-${i}` });
    assert.equal(last.status, 429);
  } finally {
    await s.close();
  }
});

test('máy khách API của giao diện nói chuyện đúng với máy chủ: báo giá, tạo đơn, tài khoản khách, đăng nhập quản trị', async () => {
  const { createApi } = await import('#frontend/src/shop/state/api.js');
  const s = await start();
  try {
    const memory = () => {
      const m = new Map();
      return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
    };
    const api = createApi({ fetchFn: fetch, base: s.base, local: memory(), session: memory() });
    assert.equal(await api.available(), true);
    assert.equal(api.captureRef('#/san-pham/ca-phe-robusta?ref=LT-ABC234'), 'LT-ABC234');
    assert.equal(api.ref(), 'LT-ABC234');

    const { quote: q } = await api.quote({ lines: [{ id: 'tra-o-long', qty: 1 }], shipping: 'standard', promo: '', ref: '' });
    assert.equal(q.subtotalVnd, 145000);
    assert.deepEqual(q.issues, []);
    assert.equal(q.personal.loggedIn, false);
    assert.equal(api.ai(), false);

    const created = await api.createOrder({
      orderId: 'ORD-CLI001',
      lines: [{ id: 'tra-o-long', qty: 1 }],
      shipping: 'standard',
      promo: '',
      customer: CUSTOMER,
      payment: PAID,
    });
    assert.equal(created.order.id, 'ORD-CLI001');

    // Tài khoản: nhận lại email đã mua, mã đăng nhập tự được gắn vào các lời gọi sau, ưu đãi theo tài khoản, đăng xuất.
    assert.equal(api.account.hasToken(), false);
    const reg = await api.account.register({ email: CUSTOMER.email, password: 'mat-khau-an-toan', fullName: CUSTOMER.fullName, claimOrderId: 'ORD-CLI001' });
    api.account.setToken(reg.token);
    assert.equal(api.account.hasToken(), true);
    assert.equal((await api.account.me()).account.orders, 1);
    assert.equal((await api.account.orders()).orders[0].id, 'ORD-CLI001');
    assert.equal((await api.quote({ lines: [{ id: 'tra-o-long', qty: 1 }] })).quote.personal.loggedIn, true);
    await api.account.logout();
    api.account.clearToken();
    await assert.rejects(
      () => api.account.me(),
      (e) => e.status === 401,
    );
    assert.equal((await api.account.emailStatus(CUSTOMER.email)).hasAccount, true);
    await assert.rejects(
      () => api.createOrder({ orderId: 'ORD-CLI002', lines: [], customer: { ...CUSTOMER, email: 'khac@example.com' }, payment: PAID }),
      (e) => e.status === 400,
    );

    await assert.rejects(
      () => api.admin.data(),
      (e) => e.status === 401,
    );
    await api.admin.login('mat-khau-thu');
    assert.equal(api.admin.hasToken(), true);
    assert.equal((await api.admin.data()).orders.length, 1);
    await api.admin.logout();
    assert.equal(api.admin.hasToken(), false);

    // Máy chủ không chạy: available() trả false và không ném lỗi.
    const dead = createApi({ fetchFn: fetch, base: 'http://127.0.0.1:9', local: memory(), session: memory() });
    assert.equal(await dead.available(), false);
  } finally {
    await s.close();
  }
});
