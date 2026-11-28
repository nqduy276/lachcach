import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ART_IDS, artSvg } from '#frontend/src/shop/art/art.js';
import { createStore } from '#frontend/src/shop/state/store.js';
import { deliveryWindow, lineKey, priceCart, SHIPPING_ZONES } from '#shared/commerce/pricing.js';
import { CATEGORIES, DEMO_PRODUCT_IDS, productById, PRODUCTS } from '#shared/data/catalog.js';

const fakeStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
};

test('catalog: id duy nhất, mỗi sản phẩm có nhóm hàng, hình minh họa và giá hợp lệ', () => {
  const ids = PRODUCTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of PRODUCTS) {
    assert.ok(
      CATEGORIES.some((c) => c.id === p.category),
      `${p.id}: nhóm ${p.category}`,
    );
    assert.ok(ART_IDS.includes(p.art), `${p.id}: thiếu hình ${p.art}`);
    assert.ok(Number.isInteger(p.priceVnd) && p.priceVnd > 0);
    assert.ok(artSvg(p.art, p.name).startsWith('<svg'));
  }
  for (const id of DEMO_PRODUCT_IDS) assert.ok(productById(id), id);
});

test('priceCart: tạm tính và phí giao nội địa', () => {
  const c = priceCart({ lines: [{ id: 'ca-phe-robusta', qty: 2 }], country: 'VN' });
  assert.equal(c.subtotalVnd, 370_000);
  assert.equal(c.shippingVnd, 30_000);
  assert.equal(c.totalVnd, 400_000);
  assert.equal(c.freeShipRemainingVnd, 30_000);
});

test('priceCart: miễn phí giao tiêu chuẩn khi đủ ngưỡng, giao nhanh thì không bao giờ miễn phí', () => {
  const lines = [
    { id: 'ca-phe-robusta', qty: 2 },
    { id: 'phin-inox', qty: 1 },
  ]; // 459.000 ₫
  assert.equal(priceCart({ lines, country: 'VN' }).shippingVnd, 0);
  assert.equal(priceCart({ lines, country: 'VN', shipping: 'express' }).shippingVnd, 65_000);
  // chỉ giao trong nước: dù nước nào được truyền vào, đơn vẫn tính theo bảng phí nội địa
  assert.equal(priceCart({ lines: [{ id: 'phin-inox', qty: 1 }], country: 'US' }).shippingVnd, SHIPPING_ZONES.domestic.options.standard.vnd);
  assert.equal(Object.keys(SHIPPING_ZONES).join(), 'domestic');
});

test('priceCart: mã giảm giá có trần, FREESHIP, mã sai bị bỏ qua', () => {
  const lines = [{ id: 'bo-am-chen', qty: 3 }]; // 2.580.000 ₫
  const a = priceCart({ lines, country: 'VN', promo: 'lachtach10' });
  assert.equal(a.discountVnd, 100_000); // 10% = 258.000 nhưng trần 100.000
  assert.equal(a.totalVnd, 2_580_000 - 100_000);
  const small = priceCart({ lines: [{ id: 'tra-o-long', qty: 1 }], country: 'VN', promo: 'LACHTACH10' });
  assert.equal(small.discountVnd, 14_500);
  assert.equal(priceCart({ lines: [{ id: 'phin-inox', qty: 1 }], country: 'VN', promo: 'FREESHIP' }).shippingVnd, 0);
  assert.equal(priceCart({ lines, country: 'VN', promo: 'KHONGCO' }).discountVnd, 0);
});

test('priceCart: giỏ trống và sản phẩm không tồn tại', () => {
  const c = priceCart({ lines: [{ id: 'khong-co', qty: 3 }], country: 'VN' });
  assert.equal(c.totalVnd, 0);
  assert.equal(c.shippingVnd, 0);
  assert.equal(c.items.length, 0);
});

test('deliveryWindow: cùng tháng và qua tháng', () => {
  const opt = { minDays: 2, maxDays: 4 };
  assert.equal(deliveryWindow(opt, new Date(2026, 9, 3)), '5 đến 7 tháng 10');
  assert.equal(deliveryWindow(opt, new Date(2026, 9, 29)), '31/10 đến 2/11');
});

test('store: cộng dồn cùng biến thể, tách biến thể khác, giới hạn số lượng', () => {
  const { actions, get } = createStore(fakeStorage());
  actions.addToCart('phin-inox', 'Đỏ', 1);
  actions.addToCart('phin-inox', 'Đỏ', 2);
  actions.addToCart('phin-inox', 'Xanh', 1);
  assert.deepEqual(
    get().cart.map((l) => [l.variant, l.qty]),
    [
      ['Đỏ', 3],
      ['Xanh', 1],
    ],
  );
  actions.setQty(lineKey('phin-inox', 'Đỏ'), 500);
  assert.equal(get().cart[0].qty, 99);
  actions.setQty(lineKey('phin-inox', 'Đỏ'), 0);
  assert.equal(get().cart[0].qty, 1); // không xuống dưới 1, muốn bỏ thì xóa dòng
  actions.removeLine(lineKey('phin-inox', 'Xanh'));
  assert.equal(get().cart.length, 1);
});

test('store: lưu và đọc lại, dữ liệu hỏng thì về mặc định, báo cho người nghe', () => {
  const storage = fakeStorage();
  const a = createStore(storage);
  let calls = 0;
  a.subscribe(() => (calls += 1));
  a.actions.toggleWish('tra-sen');
  a.actions.setShipping('express');
  assert.equal(calls, 2);
  const b = createStore(storage);
  assert.deepEqual(b.get().wishlist, ['tra-sen']);
  assert.equal(b.get().shipping, 'express');
  // bản lưu cũ có nước khác thì đọc lại vẫn là Việt Nam
  assert.equal(createStore(fakeStorage({ 'lachtach:v1': JSON.stringify({ country: 'JP' }) })).get().country, 'VN');

  const broken = createStore(fakeStorage({ 'lachtach:v1': '{không phải json' }));
  assert.equal(broken.get().country, 'VN');
  assert.deepEqual(broken.get().cart, []);
});

test('store: chỉ giữ tối đa 30 đơn mới nhất và cập nhật đúng đơn', () => {
  const { actions, get } = createStore(fakeStorage());
  for (let i = 0; i < 35; i++) actions.addOrder({ id: `ORD-${i}`, payment: { state: 'AUTHORIZED' } });
  assert.equal(get().orders.length, 30);
  assert.equal(get().orders[0].id, 'ORD-34');
  actions.updateOrder('ORD-34', { fulfillment: 'shipped' });
  assert.equal(get().orders[0].fulfillment, 'shipped');
  assert.equal(get().orders[1].fulfillment, undefined);
});

test('từ ngữ cho khách: mọi giai đoạn khách thấy đều có tên thường ngày, không lộ thuật ngữ kỹ thuật', async () => {
  const { FRIENDLY, visiblePhases } = await import('#frontend/src/shop/logic/friendly.js');
  const { FLOW_LIST } = await import('#shared/flows/index.js');
  for (const flow of FLOW_LIST) {
    const shown = visiblePhases(flow);
    assert.ok(shown.length >= 2, `${flow.id}: cần ít nhất hai giai đoạn để vẽ tiến trình`);
    // Mọi giai đoạn tự chạy (không cần shop kích hoạt) đều phải được đặt tên, trừ phần chuẩn bị từ trước của ví.
    const unnamed = flow.phases.filter((p) => !p.trigger && p.id !== 'provision' && !FRIENDLY[flow.id]?.[p.id]);
    assert.deepEqual(unnamed, [], `${flow.id}: giai đoạn chưa có tên cho khách`);
    for (const p of shown) assert.doesNotMatch(`${p.title} ${p.hint}`, /3-D Secure|ISO|DE\d|PSP|acquirer|issuer|token/i, `${flow.id}/${p.id}`);
  }
});

test('Hậu trường: kịch bản, thẻ theo phương thức và nhật ký giao dịch', async () => {
  const { SCENARIOS, createBackstage } = await import('#frontend/src/shop/state/backstage-state.js');
  const b = createBackstage();
  assert.equal(b.scenario().id, 'ok');
  b.setScenario('funds');
  assert.equal(b.panFor('card'), '4000000000009995');
  assert.equal(b.panFor('wallet'), '4000000000009995'); // ví chỉ có thành công hoặc hết tiền
  b.setScenario('otp');
  assert.equal(b.panFor('wallet'), SCENARIOS[0].pan); // ví không có OTP: dùng thẻ thành công
  assert.equal(b.panFor('card'), '4000002760003184');

  let calls = 0;
  b.subscribe(() => (calls += 1));
  const lanes = [
    { key: 'buyer', name: 'Khách hàng' },
    { key: 'merchant', name: 'Website bán hàng' },
  ];
  b.startRun({ ctx: { orderId: 'ORD-X', method: 'card', amountText: '$10.00' }, title: 'Thẻ', lanes });
  b.logStep({ step: { id: 'a', label: 'Bấm', from: 'buyer', to: 'merchant', kind: 'request', why: '', payload: { x: 1 } }, number: 1, state: 'CREATED' });
  b.logStep({ step: { id: 'b', label: 'Tự xử lý', from: 'merchant', to: 'merchant', kind: 'internal', tone: 'ok', payload: {} }, number: 2, state: 'CREATED' });
  b.endRun('done', 'AUTHORIZED');
  const run = b.get().run;
  assert.equal(calls, 4);
  assert.equal(run.log.length, 2);
  assert.equal(run.log[0].from, 'Khách hàng');
  assert.equal(run.log[1].internal, true);
  assert.equal(run.status, 'done');
  assert.equal(run.state, 'AUTHORIZED');
  b.startRun({ ctx: { orderId: 'ORD-Y', method: 'paypal', amountText: '$1' }, title: 'PayPal', lanes });
  assert.equal(b.get().run.log.length, 0); // lần chạy mới xóa nhật ký cũ
});

test('nền theo mặt hàng: mọi hình minh họa đều có chủ đề hợp lệ', async () => {
  const { THEMES, themeForArt } = await import('#frontend/src/shop/ui/backdrop-themes.js');
  const kinds = ['bean', 'leaf', 'petal', 'grain', 'bokeh', 'spark', 'ring', 'ribbon'];
  const motions = ['fall', 'rise', 'drift'];
  const extras = [null, 'ridge', 'mist', 'ripples', 'glow', 'ribbons'];
  for (const id of ART_IDS) assert.ok(THEMES[id], `thiếu chủ đề cho ${id}`);
  for (const [id, t] of Object.entries(THEMES)) {
    assert.ok(ART_IDS.includes(id), `${id}: chủ đề không có hình minh họa tương ứng`);
    assert.match(t.wash, /^#[0-9a-f]{6}$/i);
    assert.ok(t.colors.length >= 2 && t.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)));
    assert.ok(t.kinds.length && t.kinds.every((k) => kinds.includes(k)), `${id}: loại hạt`);
    assert.ok(motions.includes(t.motion) && extras.includes(t.extra));
    assert.ok(t.count > 0 && t.count <= 30, `${id}: số hạt`);
    for (const range of [t.size, t.opacity, t.speed]) assert.ok(range[0] < range[1]);
    assert.ok(t.opacity[1] <= 0.8, `${id}: hạt quá đậm sẽ che chữ`);
  }
  assert.equal(themeForArt('khong-co'), null);
  // Mỗi sản phẩm trong catalog trỏ tới một chủ đề.
  for (const p of PRODUCTS) assert.ok(themeForArt(p.art), p.id);
});

test('catalog: dữ liệu vị khớp từ vựng, mỗi cà phê và trà có đủ bốn điểm từ 1 đến 5', async () => {
  const { BREWS, FLAVORS } = await import('#shared/data/taste.js');
  const { ICON_NAMES } = await import('#frontend/src/shop/ui/icons.js');
  for (const p of PRODUCTS) {
    assert.ok(Number.isInteger(p.stock) && p.stock >= 0 && typeof p.active === 'boolean', `${p.id}: kho`);
    for (const key of p.notes ?? []) {
      assert.ok(FLAVORS[key], `${p.id}: mùi vị lạ ${key}`);
      assert.ok(ICON_NAMES.includes(key), `${p.id}: thiếu biểu tượng cho mùi vị ${key}`);
    }
    for (const key of p.brew ?? []) assert.ok(BREWS[key], `${p.id}: cách pha lạ ${key}`);
    if (p.category === 'ca-phe' || p.category === 'tra') {
      for (const axis of ['body', 'edge', 'sweet', 'aroma']) assert.ok(p.profile?.[axis] >= 1 && p.profile[axis] <= 5, `${p.id}: ${axis}`);
      assert.ok(p.brew?.length, `${p.id}: chưa có cách pha`);
    }
    if (p.category === 'ca-phe' && !p.brew.includes('loc')) assert.ok(p.roast >= 1 && p.roast <= 5, `${p.id}: mức rang`);
  }
  for (const key of Object.values(BREWS).map((b) => b.for)) assert.ok(['ca-phe', 'tra'].includes(key));
});

test('gợi ý theo gu: đậm đà ra Robusta trước, thanh nhẹ ra Arabica hoặc trà thơm, lọc theo loại và ngân sách', async () => {
  const { rankByTaste, pairWith, matchLabel } = await import('#shared/commerce/recommend.js');
  const dam = rankByTaste(PRODUCTS, { body: 5, edge: 1, kind: 'ca-phe' });
  assert.equal(dam[0].product.id, 'ca-phe-robusta');
  assert.ok(dam.every((r) => r.product.category === 'ca-phe'));
  assert.ok(dam[0].score >= dam[1].score && dam[0].score <= 100);
  assert.ok(dam[0].reasons.length > 0);

  const nhe = rankByTaste(PRODUCTS, { body: 2, aroma: 5 });
  assert.ok(['ca-phe-arabica', 'ca-phe-moka', 'tra-o-long', 'tra-sen', 'tra-lai'].includes(nhe[0].product.id), nhe[0].product.id);

  // Dụng cụ và hộp quà không có thang vị nên không bao giờ xuất hiện trong kết quả.
  assert.ok(rankByTaste(PRODUCTS, { sweet: 5 }).every((r) => r.product.profile));
  // Ngân sách thấp loại bỏ món đắt.
  assert.ok(rankByTaste(PRODUCTS, { sweet: 5, maxPriceVnd: 150_000 }).every((r) => r.product.priceVnd <= 150_000));
  // Hết hàng thì không gợi ý.
  const soldOut = PRODUCTS.map((p) => (p.id === 'ca-phe-robusta' ? { ...p, stock: 0 } : p));
  assert.ok(rankByTaste(soldOut, { body: 5 }).every((r) => r.product.id !== 'ca-phe-robusta'));
  // Cách pha khớp được cộng điểm.
  const phin = rankByTaste(PRODUCTS, { body: 3, edge: 3, sweet: 3, aroma: 3, brew: 'loc' }).find((r) => r.product.id === 'ca-phe-tui-loc');
  const base = rankByTaste(PRODUCTS, { body: 3, edge: 3, sweet: 3, aroma: 3 }).find((r) => r.product.id === 'ca-phe-tui-loc');
  assert.ok(phin.score > base.score);

  assert.ok(pairWith(productById('ca-phe-robusta'), PRODUCTS).some((p) => p.id === 'phin-inox'));
  assert.equal(matchLabel(90), 'Rất hợp gu bạn');
  assert.equal(matchLabel(50), 'Đáng thử');
});

test('kho sản phẩm: sửa, thêm, xóa, ẩn, trừ tồn kho, đặt lại, lưu và đọc lại', async () => {
  const { createCatalog, slugify } = await import('#frontend/src/shop/state/catalog-store.js');
  const storage = fakeStorage();
  const c = createCatalog(storage);
  const total = PRODUCTS.length;
  assert.equal(c.products().length, total);

  c.update('ca-phe-robusta', { priceVnd: 199_000 });
  assert.equal(c.byId('ca-phe-robusta').priceVnd, 199_000);
  c.update('ca-phe-robusta', { active: false });
  assert.equal(c.products().length, total - 1); // ẩn khỏi khách
  assert.ok(c.byId('ca-phe-robusta')); // quản trị và đơn cũ vẫn thấy

  const added = c.add({
    name: 'Cà phê Culi Gia Lai 250g',
    category: 'ca-phe',
    priceVnd: 150_000,
    art: 'bag-robusta',
    origin: 'Gia Lai',
    blurb: 'Tròn vị',
    description: 'Mô tả',
    stock: 10,
  });
  assert.equal(added.id, 'ca-phe-culi-gia-lai-250g');
  assert.equal(c.add({ name: 'Cà phê Culi Gia Lai 250g', category: 'ca-phe', priceVnd: 1, art: 'bag-robusta' }).id, 'ca-phe-culi-gia-lai-250g-2');

  c.adjustStock(added.id, -4);
  assert.equal(c.byId(added.id).stock, 6);
  c.adjustStock(added.id, -100);
  assert.equal(c.byId(added.id).stock, 0); // không âm

  c.remove('tra-sen'); // món gốc: ghi nhận đã xóa
  assert.equal(c.byId('tra-sen'), undefined);
  c.remove(added.id); // món thêm: gỡ hẳn
  assert.equal(c.byId(added.id), undefined);

  const again = createCatalog(storage);
  assert.equal(again.byId('ca-phe-robusta').priceVnd, 199_000);
  assert.equal(again.byId('tra-sen'), undefined);
  assert.ok(again.isModified());
  again.reset();
  assert.equal(again.products().length, total);
  assert.equal(again.isModified(), false);

  assert.equal(slugify('Ấm chén Bát Tràng, men rạn!'), 'am-chen-bat-trang-men-ran');
  assert.equal(createCatalog(fakeStorage({ 'lachtach:catalog:v1': 'hỏng' })).products().length, total);
});

test('thương hiệu: biểu tượng là SVG hợp lệ, id không trùng giữa các lần vẽ, tiêu đề được thoát ký tự &', async () => {
  const { markSvg, BRAND_COLORS } = await import('#frontend/src/common/brand.js');
  const a = markSvg({ size: 40, title: 'Lách Tách' });
  const b = markSvg({ size: 40 });
  assert.match(a, /^<svg /);
  assert.match(a, /aria-label="Lách Tách"/);
  assert.match(b, /aria-hidden="true"/);
  const ids = (svg) => [...svg.matchAll(/id="(m\d+-c)"/g)].map((m) => m[1]);
  assert.equal(new Set([...ids(a), ...ids(b)]).size, 2);
  assert.ok(markSvg({ size: 20 }).length < markSvg({ size: 64 }).length / 2, 'cỡ nhỏ bỏ bớt chi tiết');
  assert.match(markSvg({ colors: BRAND_COLORS }), /fill="#4a2f20"/);
});

test('thương hiệu: hai nửa biểu tượng cho màn mở đầu, mỗi nửa cắt theo một bên đường chữ S và có id riêng', async () => {
  const { markHalvesSvg } = await import('#frontend/src/common/brand.js');
  const [bean, leaf] = markHalvesSvg({ size: 120 });
  assert.match(bean, /class="brand-mark mark-bean"/);
  assert.match(leaf, /class="brand-mark mark-leaf"/);
  const clipOf = (svg) => /<clipPath id="(m\d+-h)"><path transform="[^"]+" d="M0 -40L([^"]+)"\/><\/clipPath>/.exec(svg);
  const [a, b] = [clipOf(bean), clipOf(leaf)];
  assert.ok(a && b, 'mỗi nửa có vùng cắt riêng');
  assert.notEqual(a[1], b[1]);
  assert.match(a[2], /L-40 40L-40 -40Z$/, 'nửa hạt giữ phía trái đường chữ S');
  assert.match(b[2], /L40 40L40 -40Z$/, 'nửa lá giữ phía phải');
  for (const svg of [bean, leaf]) {
    assert.ok(svg.includes(`clip-path="url(#${clipOf(svg)[1]})"`), 'hình vẽ được bọc trong vùng cắt');
    assert.match(svg, /class="mark-crack"/);
  }
});

test('đếm hành vi: cộng dồn theo ngày, bỏ tên lạ, chỉ giữ 120 ngày gần nhất, đọc lại được', async () => {
  const { createEvents, dayKey } = await import('#shared/commerce/events.js');
  const storage = fakeStorage();
  const e = createEvents(storage);
  const d = new Date(2026, 9, 5);
  e.track('view', 1, d);
  e.track('view', 2, d);
  e.track('paid', 1, d);
  e.track('khong-co', 5, d); // tên lạ bị bỏ
  assert.deepEqual(e.days()['2026-10-05'], { view: 3, paid: 1 });
  assert.equal(dayKey(new Date(2026, 0, 9)), '2026-01-09');
  assert.deepEqual(createEvents(storage).days(), e.days());
  for (let i = 0; i < 130; i++) e.track('view', 1, new Date(2026, 0, 1 + i));
  assert.equal(Object.keys(e.days()).length, 120);
  assert.equal(createEvents(fakeStorage({ 'lachtach:events:v1': 'hỏng' })).days() instanceof Object, true);
  e.clear();
  assert.deepEqual(e.days(), {});
});

test('phân tích bán hàng: dữ liệu mẫu ổn định, tổng hợp đúng doanh thu, giá vốn, phí và hòa vốn', async () => {
  const { sampleData, summarize, rangeStart, flattenOrders, breakEven, rng } = await import('#shared/commerce/analytics.js');
  const { computeFees } = await import('#shared/domain/fees.js');
  const today = new Date(2026, 9, 5);
  assert.equal(rng(7)(), rng(7)()); // cùng hạt giống, cùng kết quả
  const a = sampleData({ products: PRODUCTS, today, days: 30 });
  const b = sampleData({ products: PRODUCTS, today, days: 30 });
  assert.deepEqual(
    a.orders.map((o) => o.totalVnd),
    b.orders.map((o) => o.totalVnd),
  );
  assert.equal(Object.keys(a.events).length, 31); // 30 ngày trước và hôm nay

  // Hai đơn dựng tay để kiểm tra từng con số.
  const orders = [
    {
      id: 'A',
      at: new Date(2026, 9, 4, 10),
      country: 'VN',
      method: 'vietqr',
      paid: true,
      subtotalVnd: 300_000,
      discountVnd: 0,
      shippingVnd: 30_000,
      totalVnd: 330_000,
      items: [
        { id: 'ca-phe-robusta', qty: 1 },
        { id: 'phin-inox', qty: 2 },
      ],
      sample: false,
    },
    {
      id: 'B',
      at: new Date(2026, 9, 5, 9),
      country: 'US',
      method: 'paypal',
      paid: false,
      subtotalVnd: 100_000,
      discountVnd: 0,
      shippingVnd: 0,
      totalVnd: 100_000,
      items: [{ id: 'tra-o-long', qty: 1 }],
      sample: false,
    },
  ];
  const events = {
    '2026-10-04': { view: 100, cart: 20, checkout: 10, paid: 1, failed: 0 },
    '2026-10-05': { view: 100, cart: 10, checkout: 5, paid: 0, failed: 1 },
  };
  const s = summarize({ orders, events, products: PRODUCTS, from: rangeStart(2, today), to: today });
  assert.equal(s.orders, 1); // đơn B chưa thanh toán không tính
  assert.equal(s.grossVnd, 330_000);
  assert.equal(s.merchandiseVnd, 300_000);
  assert.equal(s.cogsVnd, 98_000 + 2 * 38_000);
  assert.equal(s.feesVnd, computeFees({ method: 'vietqr', country: 'VN', grossSettleMinor: 330_000 }).totalFeeMinor);
  assert.equal(s.contributionVnd, 300_000 - 174_000 - s.feesVnd);
  assert.deepEqual(s.funnel, { view: 200, cart: 30, checkout: 15, paid: 1, failed: 1 });
  assert.equal(s.paymentSuccess, 0.5);
  assert.equal(s.conversion, 1 / 200);
  assert.equal(s.byDay.length, 2);
  assert.equal(s.byDay[0].revenueVnd, 330_000);
  assert.equal(s.topProducts[0].id, 'ca-phe-robusta'); // 185.000 > 2 x 89.000

  assert.equal(
    flattenOrders([
      {
        id: 'X',
        createdAt: '2026-10-05T03:00:00.000Z',
        country: 'VN',
        payment: { method: 'card', state: 'CAPTURED' },
        pricing: { subtotalVnd: 1, discountVnd: 0, shippingVnd: 0, totalVnd: 1 },
        items: [{ id: 'phin-inox', qty: 1 }],
      },
    ])[0].paid,
    true,
  );
  assert.equal(breakEven({ fixedCostVnd: 39_000_000, contributionPerOrderVnd: 167_979 }).orders, 233);
  assert.equal(breakEven({ fixedCostVnd: 1, contributionPerOrderVnd: 0 }).orders, Infinity);
});

test('mô hình tài chính: số liệu nhất quán với catalog và hòa vốn đúng công thức', async () => {
  const { unitEconomics, project, fixedAt, STARTUP } = await import('../../scripts/report/finance-model.mjs');
  const ue = unitEconomics();
  // Các thành phần được làm tròn riêng nên tổng có thể lệch vài đồng.
  assert.ok(Math.abs(ue.contribution - (ue.merch - ue.cogs - ue.fees - ue.netShip - ue.packaging)) <= 2);
  assert.ok(ue.grossMarginPct > 0.4 && ue.grossMarginPct < 0.6);
  const base = project('base', ue);
  assert.equal(base.months.length, 36);
  const first = base.months.find((m) => m.profit >= 0);
  assert.equal(base.bep, first.m);
  assert.ok(first.orders * ue.contribution >= fixedAt(first.year));
  assert.ok(base.months[first.m - 2].orders * ue.contribution < fixedAt(base.months[first.m - 2].year));
  assert.ok(STARTUP.reduce((a, x) => a + x.vnd, 0) === 150_000_000);
  // Kịch bản lạc quan không bao giờ kém kịch bản thận trọng.
  assert.ok(project('optimistic', ue).yearly[0].orders > project('conservative', ue).yearly[0].orders);
});

test('biểu tượng: mọi tên được gọi trong mã đều đã được vẽ', async () => {
  const { readFileSync, readdirSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { ICON_NAMES } = await import('#frontend/src/shop/ui/icons.js');
  const { FLAVORS } = await import('#shared/data/taste.js');
  assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length);

  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (path.endsWith('.js') && !path.endsWith('shop/icons.js')) files.push(path);
    }
  };
  walk(fileURLToPath(new URL('../../frontend/src', import.meta.url)));
  const used = new Set(Object.keys(FLAVORS));
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/icon\(\s*['"]([a-z0-9-]+)['"]/g)) used.add(m[1]);
    for (const m of text.matchAll(/\bicon:\s*['"]([a-z0-9-]+)['"]/g)) used.add(m[1]);
  }
  const missing = [...used].filter((name) => !ICON_NAMES.includes(name));
  assert.deepEqual(missing, [], `Biểu tượng được gọi nhưng chưa vẽ: ${missing.join(', ')}`);
});

test('bảng màu: các cặp chữ và nền chính đạt tương phản WCAG AA', () => {
  const css = readFileSync(new URL('../../frontend/src/shop/styles/tokens.css', import.meta.url), 'utf8');
  const color = (name) => {
    const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(m, `thiếu biến màu --${name}`);
    return m[1];
  };
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const pairs = [
    ['ink', 'paper'],
    ['ink', 'card'],
    ['ink-2', 'paper'],
    ['ink-2', 'card'],
    ['paper', 'ink'],
    ['leaf', 'paper'],
    ['leaf-deep', 'leaf-soft'],
    ['clay', 'paper'],
    ['clay', 'card'],
    ['paper', 'clay'],
    ['clay-deep', 'clay-soft'],
  ];
  for (const [fg, bg] of pairs) assert.ok(ratio(color(fg), color(bg)) >= 4.5, `--${fg} trên --${bg}: ${ratio(color(fg), color(bg)).toFixed(2)}`);
});
