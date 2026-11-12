// Cửa hàng bán thật: thanh toán khi nhận hàng và chuyển khoản, vòng đời đơn do chủ cửa hàng điều khiển, tồn kho, hủy đơn, thông báo,
// đánh giá, liên hệ, ảnh tải lên, trang cho công cụ tìm kiếm, cài đặt cửa hàng và sao lưu.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { runMaintenance } from '#backend/jobs/retention.js';
import { PRODUCTS } from '#shared/data/catalog.js';

import { CUSTOMER, IDENTITY, order, signup, start, startLive } from './helpers.js';

const BANK = {
  bankBin: '970436',
  accountNumber: '0123456789',
  accountName: 'nguyen van a',
  legalName: 'Hộ kinh doanh Lách Tách',
  address: '1 Lê Lợi, Quận 1',
  phone: '0901234567',
  email: 'cuahang@example.com',
  taxId: '0312345678',
};
const stockOf = (s, id = 'ca-phe-robusta') => s.db.prepare('SELECT stock FROM products WHERE id = ?').get(id).stock;
const row = (s, id) => ({ ...s.db.prepare('SELECT payment_state AS payment, fulfillment FROM orders WHERE id = ?').get(id) });

test('thông tin cửa hàng: chế độ trình diễn không có cách thanh toán thật; chế độ bán thật liệt kê cách thanh toán dùng được và việc còn thiếu', async () => {
  const demo = await start();
  const live = await startLive({ configured: false });
  try {
    const d = (await demo.call('GET', '/api/store')).json;
    assert.equal(d.mode, 'demo');
    assert.deepEqual(d.payments, []);

    let l = (await live.call('GET', '/api/store')).json;
    assert.equal(l.mode, 'live');
    assert.deepEqual(
      l.payments.map((m) => m.id),
      ['cod'],
    ); // chưa có tài khoản ngân hàng nên chưa bật chuyển khoản
    assert.equal(l.bank, null);
    assert.ok(l.issues.some((i) => /tên pháp lý/.test(i)));
    assert.ok(l.issues.some((i) => /tài khoản ngân hàng/.test(i)));

    const admin = await live.adminHeaders();
    assert.equal((await live.call('GET', '/api/admin/settings')).status, 401);
    const saved = await live.call('PUT', '/api/admin/settings', BANK, admin);
    assert.equal(saved.status, 200);
    l = (await live.call('GET', '/api/store')).json;
    assert.deepEqual(
      l.payments.map((m) => m.id),
      ['bank', 'cod'],
    );
    assert.equal(l.bank.bankName, 'Vietcombank');
    assert.equal(l.bank.accountName, 'NGUYEN VAN A'); // tên chủ tài khoản được viết hoa
    assert.deepEqual(l.issues, []);
    assert.equal(l.profile.taxId, '0312345678');

    // Dữ liệu sai bị từ chối; khóa lạ bị bỏ qua.
    assert.equal((await live.call('PUT', '/api/admin/settings', { taxId: '123' }, admin)).status, 400);
    assert.equal((await live.call('PUT', '/api/admin/settings', { codFeeVnd: -5 }, admin)).status, 400);
    assert.equal((await live.call('PUT', '/api/admin/settings', { khongCo: 'x', email: 'khong-phai-email' }, admin)).status, 400);
    await live.call('PUT', '/api/admin/settings', { khongCo: 'x' }, admin);
    assert.equal(live.db.prepare("SELECT COUNT(*) AS n FROM settings WHERE key = 'khongCo'").get().n, 0);
    // Tắt chuyển khoản thì không còn là cách thanh toán.
    await live.call('PUT', '/api/admin/settings', { bankEnabled: false }, admin);
    assert.deepEqual(
      (await live.call('GET', '/api/store')).json.payments.map((m) => m.id),
      ['cod'],
    );
  } finally {
    await demo.close();
    await live.close();
  }
});

test('đặt hàng thật: chỉ nhận COD và chuyển khoản, trạng thái do máy chủ quyết định, trừ tồn kho, phí COD, thông báo cho chủ cửa hàng', async () => {
  const hooks = [];
  const s = await startLive({ hooks });
  try {
    const admin = await s.adminHeaders();
    await s.call('PUT', '/api/admin/settings', { ...BANK, codFeeVnd: 15000 }, admin);
    const before = stockOf(s);

    // Phương thức mô phỏng bị từ chối; khách không tự khai đã thanh toán.
    assert.equal((await s.call('POST', '/api/orders', order('ORD-LIVE01', { payment: { method: 'card', state: 'AUTHORIZED', last4: '4242' } }))).status, 400);
    const cod = await s.call('POST', '/api/orders', order('ORD-LIVE02', { payment: { method: 'cod', state: 'SETTLED' } }));
    assert.equal(cod.status, 201, JSON.stringify(cod.json));
    assert.equal(cod.json.order.payment.state, 'REQUIRES_ACTION');
    assert.equal(cod.json.order.fulfillment, 'packing');
    assert.equal(cod.json.order.pricing.paymentFeeVnd, 15000);
    assert.equal(cod.json.order.pricing.totalVnd, 370000 + 30000 + 15000);
    assert.equal(stockOf(s), before - 2);

    // Báo giá hiện phí COD, chuyển khoản không có phí.
    const lines = [{ id: 'ca-phe-robusta', qty: 2 }];
    assert.equal((await s.call('POST', '/api/quote', { lines, method: 'cod' })).json.quote.totalVnd, 415000);
    assert.equal((await s.call('POST', '/api/quote', { lines, method: 'bank' })).json.quote.totalVnd, 400000);

    const bank = await s.call('POST', '/api/orders', order('ORD-LIVE03', { payment: { method: 'bank' } }));
    assert.equal(bank.json.order.pricing.totalVnd, 400000);
    assert.equal(bank.json.order.payment.state, 'REQUIRES_ACTION');

    // Tắt chuyển khoản thì không đặt được bằng chuyển khoản.
    await s.call('PUT', '/api/admin/settings', { bankEnabled: false }, admin);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-LIVE04', { payment: { method: 'bank' } }))).status, 409);

    // Chủ cửa hàng nhận thông báo từng đơn mới.
    assert.equal(hooks.filter((h) => h.body.event === 'order.created').length, 2);
    assert.match(hooks[0].body.text, /Đơn mới ORD-LIVE02/);
    assert.equal(hooks[0].body.content, hooks[0].body.text);

    // Đặt lại cùng mã: chỉ chủ đơn nhận lại nội dung, người khác chỉ thấy mã.
    const again = await s.call('POST', '/api/orders', order('ORD-LIVE02'));
    assert.equal(again.json.duplicate, true);
    assert.equal(again.json.order.customer.address, CUSTOMER.address);
    const stranger = await s.call('POST', '/api/orders', order('ORD-LIVE02', { customer: { ...CUSTOMER, email: 'nguoi.la@example.com' } }));
    assert.deepEqual(stranger.json.order, { id: 'ORD-LIVE02' });
  } finally {
    await s.close();
  }
});

test('máy chủ không có ổ đĩa bền thì không nhận đơn thật (dữ liệu sẽ mất)', async () => {
  const s = await startLive({ persistent: false });
  try {
    assert.equal((await s.call('GET', '/api/store')).json.ready, false);
    const r = await s.call('POST', '/api/orders', order('ORD-LIVE05'));
    assert.equal(r.status, 503);
    assert.equal(r.json.error.code, 'not_persistent');
  } finally {
    await s.close();
  }
});

test('vòng đời đơn chuyển khoản: chưa nhận tiền thì chưa giao; nhận tiền, giao kèm mã vận đơn, đã giao; ghi chú nội bộ không lộ cho khách', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    await s.call('PUT', '/api/admin/settings', BANK, admin);
    await s.call('POST', '/api/orders', order('ORD-LIFE01', { payment: { method: 'bank' } }));
    const act = (action, extra = {}) => s.call('PATCH', '/api/admin/orders/ORD-LIFE01', { action, ...extra }, admin);

    assert.equal((await act('ship')).status, 409); // chưa thấy tiền
    assert.equal((await act('deliver')).status, 409);
    assert.equal((await act('capture')).json.order.payment.state, 'CAPTURED');
    assert.equal((await act('capture')).status, 409); // không nhận tiền hai lần
    const shipped = (await act('ship', { carrier: 'Giao Hàng Nhanh', tracking: 'GHN123456' })).json.order;
    assert.equal(shipped.fulfillment, 'shipped');
    assert.deepEqual({ carrier: shipped.shipment.carrier, tracking: shipped.shipment.tracking }, { carrier: 'Giao Hàng Nhanh', tracking: 'GHN123456' });
    assert.equal((await act('cancel')).status, 409); // đã giao cho vận chuyển thì không hủy được
    const done = (await act('deliver')).json.order;
    assert.deepEqual({ f: done.fulfillment, p: done.payment.state }, { f: 'delivered', p: 'SETTLED' });
    assert.deepEqual(
      done.payment.history.map((h) => h.state),
      ['REQUIRES_ACTION', 'CAPTURED', 'SETTLED'],
    );

    await act('note', { note: 'Khách dặn gọi trước khi giao' });
    assert.equal(s.db.prepare("SELECT payload FROM orders WHERE id = 'ORD-LIFE01'").get().payload.includes('Khách dặn gọi'), true);
    const mine = (await s.call('GET', `/api/orders/ORD-LIFE01?email=${CUSTOMER.email}`)).json.order;
    assert.equal(mine.shipment.tracking, 'GHN123456');
    assert.ok(!('notes' in mine) && !('customerId' in mine));
    assert.equal((await s.call('PATCH', '/api/admin/orders/ORD-LIFE01', { action: 'note', note: 'x' })).status, 401);
    assert.equal((await act('bay-bay')).status, 400);

    // Mọi thao tác đều có trong nhật ký.
    const log = (await s.call('GET', '/api/admin/audit', undefined, admin)).json.log.map((l) => l.action);
    assert.ok(['order.capture', 'order.ship', 'order.deliver'].every((a) => log.includes(a)));
  } finally {
    await s.close();
  }
});

test('đơn COD: giao hàng thì thu tiền và quyết toán; doanh thu và hạng thành viên chỉ tính khi đã thu', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    const me = await signup(s);
    await s.call('POST', '/api/orders', order('ORD-COD001'), me.headers);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, me.headers)).json.account.orders, 0); // chưa thu tiền: chưa tính vào chi tiêu
    const patch = (action) => s.call('PATCH', '/api/admin/orders/ORD-COD001', { action }, admin);
    assert.equal((await patch('ship')).json.order.fulfillment, 'shipped'); // COD giao được ngay, không cần có tiền trước
    assert.equal((await patch('deliver')).json.order.payment.state, 'SETTLED');
    assert.equal((await s.call('GET', '/api/auth/me', undefined, me.headers)).json.account.orders, 1);
    assert.equal((await s.call('GET', '/api/auth/me', undefined, me.headers)).json.account.spendVnd, 400000 - 18500);
  } finally {
    await s.close();
  }
});

test('hủy đơn: trả tồn kho, đơn đã nhận tiền được đánh dấu cần hoàn tiền, khách tự hủy khi chưa giao và chỉ hủy được đơn của mình', async () => {
  const hooks = [];
  const s = await startLive({ hooks });
  try {
    const admin = await s.adminHeaders();
    await s.call('PUT', '/api/admin/settings', BANK, admin);
    const before = stockOf(s);

    await s.call('POST', '/api/orders', order('ORD-CANC01', { payment: { method: 'bank' } }));
    assert.equal(stockOf(s), before - 2);
    const cancelled = (await s.call('PATCH', '/api/admin/orders/ORD-CANC01', { action: 'cancel', reason: 'Khách đổi ý' }, admin)).json.order;
    assert.deepEqual(
      { f: cancelled.fulfillment, p: cancelled.payment.state, r: cancelled.cancel.reason, refund: cancelled.cancel.refundDue },
      { f: 'cancelled', p: 'CANCELLED', r: 'Khách đổi ý', refund: false },
    );
    assert.equal(stockOf(s), before);
    assert.equal((await s.call('PATCH', '/api/admin/orders/ORD-CANC01', { action: 'cancel' }, admin)).status, 409); // không hủy hai lần, không trả kho hai lần
    assert.equal(stockOf(s), before);

    // Đã nhận tiền rồi mới hủy: cần hoàn tiền thủ công, đơn không còn tính doanh thu.
    await s.call('POST', '/api/orders', order('ORD-CANC02', { payment: { method: 'bank' } }));
    await s.call('PATCH', '/api/admin/orders/ORD-CANC02', { action: 'capture' }, admin);
    const refund = (await s.call('PATCH', '/api/admin/orders/ORD-CANC02', { action: 'cancel' }, admin)).json.order;
    assert.equal(refund.cancel.refundDue, true);
    assert.equal(row(s, 'ORD-CANC02').payment, 'CANCELLED');

    // Khách tự hủy: đúng email thì được, sai email hoặc đã giao cho vận chuyển thì không.
    await s.call('POST', '/api/orders', order('ORD-CANC03'));
    assert.equal((await s.call('POST', '/api/orders/ORD-CANC03/cancel', { email: 'nguoi.la@example.com' })).status, 404);
    const own = await s.call('POST', '/api/orders/ORD-CANC03/cancel', { email: CUSTOMER.email, reason: 'Đặt nhầm' });
    assert.equal(own.json.order.fulfillment, 'cancelled');
    assert.equal(stockOf(s), before);
    await s.call('POST', '/api/orders', order('ORD-CANC04'));
    await s.call('PATCH', '/api/admin/orders/ORD-CANC04', { action: 'ship' }, admin);
    assert.equal((await s.call('POST', '/api/orders/ORD-CANC04/cancel', { email: CUSTOMER.email })).status, 409);
    assert.ok(hooks.some((h) => h.body.event === 'order.cancelled'));
  } finally {
    await s.close();
  }
});

test('đơn chuyển khoản quá hạn chưa thấy tiền tự hủy và trả tồn kho; đơn COD và đơn đã nhận tiền thì giữ', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    await s.call('PUT', '/api/admin/settings', BANK, admin);
    const before = stockOf(s);
    await s.call('POST', '/api/orders', order('ORD-EXP001', { payment: { method: 'bank' } }));
    await s.call('POST', '/api/orders', order('ORD-EXP002', { payment: { method: 'bank' } }));
    await s.call('PATCH', '/api/admin/orders/ORD-EXP002', { action: 'capture' }, admin);
    await s.call('POST', '/api/orders', order('ORD-EXP003'));
    assert.equal(stockOf(s), before - 6);

    const soon = Date.now() + 23 * 3600_000;
    assert.equal(runMaintenance(s.db, { now: soon, expireHours: 24 }).expired, 0);
    const later = Date.now() + 25 * 3600_000;
    assert.equal(runMaintenance(s.db, { now: later, expireHours: 24 }).expired, 1);
    assert.deepEqual(row(s, 'ORD-EXP001'), { payment: 'CANCELLED', fulfillment: 'cancelled' });
    assert.equal(row(s, 'ORD-EXP002').fulfillment, 'packing');
    assert.equal(row(s, 'ORD-EXP003').fulfillment, 'packing');
    assert.equal(stockOf(s), before - 4);
    assert.equal(runMaintenance(s.db, { now: later, expireHours: 24 }).expired, 0); // chạy lại không hủy thêm
  } finally {
    await s.close();
  }
});

test('đánh giá: chỉ khách đã mua và đã thanh toán mới viết được, mỗi người một đánh giá, tên rút gọn, có điểm trung bình, quản trị xóa được', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    const me = await signup(s, 'minh.anh@example.com', 'Nguyễn Minh Anh');
    const write = (rating, body = 'Cà phê thơm, đậm vừa, pha phin rất hợp.', headers = me.headers) =>
      s.call('POST', '/api/products/ca-phe-robusta/reviews', { rating, title: 'Rất ổn', body }, headers);

    assert.equal((await write(5, undefined, {})).status, 401);
    const before = (await s.call('GET', '/api/products/ca-phe-robusta/reviews', undefined, me.headers)).json;
    assert.deepEqual({ canReview: before.canReview, count: before.summary.count }, { canReview: false, count: 0 });
    assert.equal((await write(5)).status, 403); // chưa mua

    await s.call('POST', '/api/orders', order('ORD-REV001'), me.headers);
    assert.equal((await write(5)).status, 403); // đặt rồi nhưng chưa thu tiền (COD)
    await s.call('PATCH', '/api/admin/orders/ORD-REV001', { action: 'ship' }, admin);
    await s.call('PATCH', '/api/admin/orders/ORD-REV001', { action: 'deliver' }, admin);
    assert.equal((await s.call('GET', '/api/products/ca-phe-robusta/reviews', undefined, me.headers)).json.canReview, true);

    assert.equal((await write(0)).status, 400);
    assert.equal((await write(6)).status, 400);
    assert.equal((await write(5, 'ngắn')).status, 400);
    assert.equal((await write(5)).status, 201);
    assert.equal((await write(4, 'Sau vài tuần dùng vẫn thấy ngon, đóng gói kỹ.')).status, 201); // viết lại thì thay thế

    const out = (await s.call('GET', '/api/products/ca-phe-robusta/reviews')).json;
    assert.deepEqual(
      { count: out.summary.count, avg: out.summary.avg, d4: out.summary.distribution[4], d5: out.summary.distribution[5] },
      { count: 1, avg: 4, d4: 1, d5: 0 },
    );
    assert.equal(out.reviews[0].author, 'Anh N.');
    assert.ok(!JSON.stringify(out).includes('minh.anh@example.com'));

    // Điểm hiện ở danh mục; sản phẩm khác không bị ảnh hưởng.
    const list = (await s.call('GET', '/api/products')).json.products;
    assert.deepEqual(list.find((p) => p.id === 'ca-phe-robusta').rating, { avg: 4, count: 1 });
    assert.equal(list.find((p) => p.id === 'tra-o-long').rating, undefined);
    assert.equal(list.find((p) => p.id === 'ca-phe-robusta').sold, 2);
    assert.equal((await s.call('POST', '/api/products/tra-o-long/reviews', { rating: 5, body: 'Chưa từng mua nhưng vẫn viết.' }, me.headers)).status, 403);

    const id = (await s.call('GET', '/api/admin/reviews', undefined, admin)).json.reviews[0].id;
    assert.equal((await s.call('DELETE', `/api/admin/reviews/${id}`, undefined, admin)).status, 200);
    assert.equal((await s.call('GET', '/api/products/ca-phe-robusta/reviews')).json.summary.count, 0);
  } finally {
    await s.close();
  }
});

test('liên hệ: lưu tin nhắn, báo cho chủ cửa hàng, bỏ qua tin của máy (ô bẫy), kiểm tra dữ liệu, quản trị đánh dấu đã xử lý', async () => {
  const hooks = [];
  const s = await startLive({ hooks });
  try {
    const admin = await s.adminHeaders();
    const send = (extra = {}) =>
      s.call('POST', '/api/contact', {
        name: 'Lan',
        email: 'lan@example.com',
        phone: '0912345678',
        message: 'Shop còn giao hàng ra Hà Nội không ạ?',
        ...extra,
      });
    assert.equal((await send({ name: '' })).status, 400);
    assert.equal((await send({ email: 'sai' })).status, 400);
    assert.equal((await send({ message: 'ngắn' })).status, 400);
    assert.equal((await send({ website: 'http://spam.example' })).status, 200); // máy điền ô bẫy: giả vờ nhận, không lưu
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM contact_messages').get().n, 0);
    assert.equal((await send()).status, 201);
    assert.equal(hooks.filter((h) => h.body.event === 'contact.new').length, 1);

    const { messages } = (await s.call('GET', '/api/admin/messages', undefined, admin)).json;
    assert.equal(messages.length, 1);
    assert.equal(messages[0].handled, false);
    assert.equal((await s.call('PATCH', `/api/admin/messages/${messages[0].id}`, { handled: true }, admin)).status, 200);
    assert.equal((await s.call('GET', '/api/admin/messages', undefined, admin)).json.messages[0].handled, true);
    assert.equal((await s.call('GET', '/api/admin/messages')).status, 401);
    for (let i = 0; i < 4; i++) await send();
    assert.equal((await send()).status, 429); // giới hạn 5 tin mỗi phút
  } finally {
    await s.close();
  }
});

// Ảnh PNG nhỏ nhất hợp lệ (1x1 điểm ảnh).
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('ảnh sản phẩm: chỉ quản trị tải lên, chỉ nhận ảnh thật dưới 3 MB, phát lại có lưu đệm, gắn được vào sản phẩm và bị lọc nếu nguồn lạ', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    assert.equal((await s.call('POST', '/api/admin/uploads', { dataUrl: PNG })).status, 401);
    assert.equal((await s.call('POST', '/api/admin/uploads', { dataUrl: 'data:text/html;base64,PGgxPng=' }, admin)).status, 400);
    assert.equal(
      (
        await s.call(
          'POST',
          '/api/admin/uploads',
          { dataUrl: `data:image/png;base64,${Buffer.from('khong phai anh, chi la chu thuong').toString('base64')}` },
          admin,
        )
      ).status,
      400,
    ); // sai dấu đầu tệp
    const big = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3 * 1024 * 1024)]).toString('base64')}`;
    assert.equal((await s.call('POST', '/api/admin/uploads', { dataUrl: big }, admin)).status, 413);

    const up = await s.call('POST', '/api/admin/uploads', { dataUrl: PNG }, admin);
    assert.equal(up.status, 201);
    assert.match(up.json.url, /^\/uploads\/[a-f0-9]{16}$/);
    const file = await fetch(s.base + up.json.url);
    assert.equal(file.headers.get('content-type'), 'image/png');
    assert.match(file.headers.get('cache-control'), /immutable/);
    assert.equal(
      Buffer.from(await file.arrayBuffer())
        .subarray(1, 4)
        .toString(),
      'PNG',
    );
    assert.equal((await fetch(`${s.base}/uploads/${'0'.repeat(16)}`)).status, 404);

    const put = await s.call(
      'PUT',
      '/api/admin/products/ca-phe-robusta',
      {
        sku: 'LT-CP-001',
        photos: [
          { src: up.json.url, alt: 'Túi Robusta' },
          { src: 'https://nguoi-la.example/anh.jpg', alt: 'bị loại' },
          { src: 'products/robusta.jpg', alt: 'ảnh có sẵn', credit: { title: 'Ảnh', author: 'A', license: 'CC BY 4.0', page: 'javascript:alert(1)' } },
        ],
      },
      admin,
    );
    assert.equal(put.status, 200, JSON.stringify(put.json));
    const photos = put.json.product.photos;
    assert.deepEqual(
      photos.map((p) => p.src),
      [up.json.url, 'products/robusta.jpg'],
    );
    assert.equal(photos[1].credit.page, ''); // liên kết không phải https bị bỏ
    const pub = (await s.call('GET', '/api/products/ca-phe-robusta')).json.product;
    assert.equal(pub.sku, 'LT-CP-001');
    assert.ok(!('costVnd' in pub));
  } finally {
    await s.close();
  }
});

test('trang cho công cụ tìm kiếm: trang sản phẩm có dữ liệu có cấu trúc và đánh giá, sơ đồ trang, robots.txt', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    const me = await signup(s);
    await s.call('POST', '/api/orders', order('ORD-SEO001'), me.headers);
    await s.call('PATCH', '/api/admin/orders/ORD-SEO001', { action: 'ship' }, admin);
    await s.call('PATCH', '/api/admin/orders/ORD-SEO001', { action: 'deliver' }, admin);
    await s.call('POST', '/api/products/ca-phe-robusta/reviews', { rating: 5, body: 'Rất thơm, giao nhanh, sẽ mua lại.' }, me.headers);

    const page = await s.call('GET', '/san-pham/ca-phe-robusta');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(page.text)[1]);
    assert.deepEqual(
      { type: ld['@type'], price: ld.offers.price, cur: ld.offers.priceCurrency, rating: ld.aggregateRating.ratingValue, n: ld.aggregateRating.reviewCount },
      { type: 'Product', price: 185000, cur: 'VND', rating: 5, n: 1 },
    );
    assert.match(page.text, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/san-pham\/ca-phe-robusta">/);
    assert.equal((await s.call('GET', '/san-pham/khong-co')).status, 404);

    const map = await s.call('GET', '/sitemap.xml');
    assert.equal((map.text.match(/<url>/g) ?? []).length, PRODUCTS.length + 1); // trang chủ và từng sản phẩm
    const robots = await s.call('GET', '/robots.txt');
    assert.match(robots.text, /Disallow: \/api\//);
    assert.match(robots.text, /Sitemap: http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
  } finally {
    await s.close();
  }
});

test('sao lưu: tải một bản cơ sở dữ liệu SQLite hợp lệ (chỉ quản trị); sao lưu hằng ngày giữ số bản quy định', async () => {
  const s = await startLive();
  try {
    assert.equal((await s.call('GET', '/api/admin/backup')).status, 401);
    const res = await fetch(`${s.base}/api/admin/backup`, { headers: await s.adminHeaders() });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /lachtach-\d{4}-\d{2}-\d{2}\.db/);
    assert.equal(
      Buffer.from(await res.arrayBuffer())
        .subarray(0, 15)
        .toString(),
      'SQLite format 3',
    );

    const dir = join(mkdtempSync(join(tmpdir(), 'lachtach-bk-')), 'sao-luu');
    const day = (n) => Date.UTC(2026, 9, n, 12);
    for (let n = 1; n <= 5; n++) assert.match(runMaintenance(s.db, { now: day(n), backupDir: dir, backupKeep: 3 }).backup, /^lachtach-2026-10-0\d\.db$/);
    assert.equal(runMaintenance(s.db, { now: day(5), backupDir: dir, backupKeep: 3 }).backup, null); // một ngày một bản
    assert.deepEqual(readdirSync(dir).sort(), ['lachtach-2026-10-03.db', 'lachtach-2026-10-04.db', 'lachtach-2026-10-05.db']);
    assert.equal(existsSync(join(dir, 'lachtach-2026-10-01.db')), false);
  } finally {
    await s.close();
  }
});

test('cửa hàng mới chưa điền thông tin định danh thì chưa nhận đơn; điền xong là nhận được', async () => {
  const s = await startLive({ configured: false });
  try {
    assert.equal((await s.call('GET', '/api/store')).json.ready, false);
    const refused = await s.call('POST', '/api/orders', order('ORD-CHUA-DIEN', { payment: { method: 'cod' } }));
    assert.equal(refused.status, 503);
    assert.equal(refused.json.error.code, 'not_ready');

    await s.call('PUT', '/api/admin/settings', IDENTITY, await s.adminHeaders());
    assert.equal((await s.call('GET', '/api/store')).json.ready, true);
    assert.equal((await s.call('POST', '/api/orders', order('ORD-DA-DIEN', { payment: { method: 'cod' } }))).status, 201);
  } finally {
    await s.close();
  }
});

test('dashboard bán thật: COD và chuyển khoản được tính vào doanh thu khi đã thu tiền, không có phí cổng thanh toán', async () => {
  const s = await startLive();
  try {
    const admin = await s.adminHeaders();
    await s.call('PUT', '/api/admin/settings', BANK, admin);
    await s.call('POST', '/api/orders', order('ORD-DASH01', { payment: { method: 'bank' } }));
    await s.call('POST', '/api/orders', order('ORD-DASH02'));
    await s.call('POST', '/api/orders', order('ORD-DASH03'));
    const act = (id, action) => s.call('PATCH', `/api/admin/orders/${id}`, { action }, admin);
    await act('ORD-DASH01', 'capture');
    await act('ORD-DASH02', 'ship');
    await act('ORD-DASH02', 'deliver');

    const res = await s.call('GET', '/api/admin/analytics?days=7', undefined, admin);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.orders, 2); // đơn ORD-DASH03 chưa thu tiền
    assert.equal(res.json.feesVnd, 0);
    assert.deepEqual(Object.keys(res.json.byMethod).sort(), ['bank', 'cod']);
    assert.equal((await s.call('POST', '/api/admin/demo', {}, admin)).status, 409); // không nạp đơn giả vào cửa hàng thật
  } finally {
    await s.close();
  }
});
