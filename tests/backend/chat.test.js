// Chatbot (lớp luật) và gợi ý theo gu: nhận ý định đúng với tiếng Việt có và không dấu, biết chế độ bán thật, hiểu ngân sách và phủ định,
// dữ liệu vị của mọi sản phẩm hợp lệ, gợi ý chỉ chọn món còn hàng và trong ngân sách, hiểu yêu cầu bằng AI luôn được làm sạch.
import assert from 'node:assert/strict';
import test from 'node:test';

import { createApp } from '#backend/app.js';
import { reply } from '#backend/services/chatbot.js';
import { ruleReply } from '#backend/services/chat-rules.js';
import { cleanPrefs, interpretRequest, recommendByTaste } from '#backend/services/recommend.js';
import { parseTaste } from '#backend/services/taste-text.js';
import { openDb } from '#database/connection.js';
import { getProduct, saveProduct } from '#database/repositories/index.js';
import { BREWS, FLAVORS } from '#shared/data/taste.js';
import { PRODUCTS } from '#shared/data/catalog.js';

const shop = () => {
  const db = openDb(':memory:');
  createApp({ db });
  return db;
};
const LIVE = {
  mode: 'live',
  payments: [
    { id: 'bank', name: 'Chuyển khoản ngân hàng', feeVnd: 0 },
    { id: 'cod', name: 'Thanh toán khi nhận hàng (COD)', feeVnd: 18_500 },
  ],
  profile: { legalName: 'Hộ kinh doanh Lách Tách', address: '1 Lê Lợi, Quận 1', phone: '0901234567', email: 'cuahang@example.com', hours: '8 đến 20 giờ' },
};

test('chatbot: mỗi câu hỏi thường gặp ra đúng ý định, kể cả khi gõ không dấu hoặc có từ dễ nhầm', () => {
  const db = shop();
  const cases = [
    ['xin chào', 'greeting'],
    ['phí giao hàng bao nhiêu', 'shipping'],
    ['có giao đi Hà Nội không, mất mấy ngày', 'shipping'],
    ['ship bao lau', 'shipping'],
    ['các cách thanh toán', 'payment'],
    ['mua bằng thẻ được không', 'payment'],
    ['mã giảm giá', 'promo'],
    ['tích điểm thế nào', 'promo'], // "thế nào" không được hiểu là "thẻ"
    ['đổi trả thế nào', 'returns'],
    ['cách pha phin', 'brew'],
    ['pha trà ấm thế nào', 'brew'],
    ['hãm trà bao nhiêu độ', 'brew'],
    ['quà tặng', 'gift'],
    ['mua quà cho sếp', 'gift'],
    ['nhân viên', 'handoff'],
    ['hoàn tiền', 'handoff'],
    ['kiểm tra đơn hàng', 'order-ask'],
    ['ORD-ABC123', 'order-ask'],
    ['giờ mở cửa', 'contact'],
    ['robusta', 'product'],
    ['gợi ý cà phê đậm', 'recommend'],
    ['tôi đang tìm trà nhẹ nhé', 'recommend'], // "đang", "nhé" không phải "đắng", "nhẹ"
    ['cà phê đảm bảo tươi', 'recommend'],
    ['thời tiết hôm nay', 'fallback'],
    ['asdfgh', 'fallback'],
    ['', 'empty'],
  ];
  for (const [message, intent] of cases) assert.equal(ruleReply(db, { message }).intent, intent, `"${message}"`);
});

test('chatbot: so sánh hai món, phân biệt bình moka với cà phê Moka, hộp quà theo ngân sách và loại', () => {
  const db = shop();
  const compare = ruleReply(db, { message: 'ô long với shan tuyết khác nhau chỗ nào' });
  assert.deepEqual(compare.cards.map((c) => c.id).sort(), ['tra-o-long', 'tra-shan-tuyet']);

  assert.equal(ruleReply(db, { message: 'bình moka dùng thế nào' }).cards[0].id, 'binh-moka');
  assert.notEqual(ruleReply(db, { message: 'moka pot có khó dùng không' }).cards[0]?.id, 'ca-phe-moka');

  const gifts = ruleReply(db, { message: 'mua quà cho sếp thích uống trà, ngân sách khoảng 700k' });
  assert.equal(gifts.cards[0].id, 'qua-tra-viet'); // trà trước, trong 700.000 ₫
  assert.ok(gifts.cards.every((c) => c.priceVnd <= 700_000));
  assert.match(ruleReply(db, { message: 'quà dưới 100k' }).reply, /ngân sách/);
});

test('chatbot ở chế độ bán thật: nói đúng cách thanh toán và thông tin liên hệ của cửa hàng', () => {
  const db = shop();
  const pay = ruleReply(db, { message: 'thanh toán thế nào', store: LIVE }).reply;
  assert.match(pay, /Chuyển khoản ngân hàng/);
  assert.match(pay, /COD/);
  assert.doesNotMatch(pay, /Visa|PayPal|Apple Pay/);
  assert.match(ruleReply(db, { message: 'cửa hàng ở đâu', store: LIVE }).reply, /1 Lê Lợi/);
  assert.match(ruleReply(db, { message: 'nhân viên', store: LIVE }).reply, /8 đến 20 giờ/);
  assert.match(ruleReply(db, { message: 'thanh toán', store: { ...LIVE, payments: [] } }).reply, /hoàn tất thiết lập/);
  assert.match(ruleReply(db, { message: 'thanh toán' }).reply, /Visa/); // chế độ trình diễn giữ nguyên
});

test('hiểu câu nói thành bộ gu: phủ định, ngân sách, từ dễ nhầm dấu', () => {
  assert.deepEqual(parseTaste('cà phê đậm, ít chua, dưới 200k, pha phin'), { kind: 'ca-phe', body: 5, edge: 1, brew: 'phin', maxPriceVnd: 200_000 });
  assert.equal(parseTaste('thứ gì ngọt ngọt không đắng khoảng 250 nghìn').body, 2); // "không đắng" là nhẹ, không phải đậm
  assert.equal(parseTaste('thứ gì ngọt ngọt không đắng khoảng 250 nghìn').maxPriceVnd, 250_000);
  assert.equal(parseTaste('ngân sách khoảng 700k').maxPriceVnd, 700_000);
  assert.equal(parseTaste('dưới 1,5 triệu').maxPriceVnd, 1_500_000);
  assert.equal(parseTaste('không quá 200.000').maxPriceVnd, 200_000);
  assert.equal(parseTaste('dưới 200000').maxPriceVnd, 200_000);
  assert.equal(parseTaste('tôi đang tìm cà phê').body, undefined); // "đang" không phải "đắng"
  assert.equal(parseTaste('cà phê đảm bảo tươi').body, undefined); // "đảm" không phải "đậm"
  assert.equal(parseTaste('chưa biết chọn gì').edge, undefined); // "chưa" không phải "chua"
  assert.equal(parseTaste('goi y tra nhe').body, 2); // gõ không dấu vẫn hiểu
});

test('dữ liệu vị của mọi sản phẩm hợp lệ để gợi ý chấm điểm được', () => {
  for (const p of PRODUCTS) {
    assert.ok(p.priceVnd > p.costVnd, `${p.id}: giá bán phải lớn hơn giá vốn`);
    assert.ok(p.blurb && p.description, `${p.id}: thiếu lời giới thiệu`);
    if (!p.profile) continue;
    for (const axis of ['body', 'edge', 'sweet', 'aroma']) assert.ok(p.profile[axis] >= 1 && p.profile[axis] <= 5, `${p.id}.${axis}`);
    for (const n of p.notes ?? []) assert.ok(n in FLAVORS, `${p.id}: mùi vị lạ "${n}"`);
    for (const b of p.brew ?? []) assert.ok(b in BREWS, `${p.id}: cách pha lạ "${b}"`);
    assert.ok((p.brew ?? []).length > 0, `${p.id}: chưa ghi cách pha hợp`);
  }
});

test('gợi ý theo gu: chỉ món còn hàng, đúng loại, trong ngân sách, có lý do giải thích', () => {
  const db = shop();
  const { items } = recommendByTaste(db, { prefs: { kind: 'ca-phe', body: 5, edge: 1, maxPriceVnd: 200_000 }, limit: 5 });
  assert.equal(items[0].id, 'ca-phe-robusta');
  assert.ok(items.every((p) => p.category === 'ca-phe' && p.priceVnd <= 200_000));
  assert.ok(items[0].reasons.length > 0);
  assert.ok(
    items.every((p, i) => i === 0 || items[i - 1].score >= p.score),
    'xếp từ khớp nhất',
  );

  saveProduct(db, { ...getProduct(db, 'ca-phe-robusta'), stock: 0 });
  const after = recommendByTaste(db, { prefs: { kind: 'ca-phe', body: 5, edge: 1 }, limit: 8 }).items;
  assert.ok(!after.some((p) => p.id === 'ca-phe-robusta'), 'món hết hàng không được gợi ý');

  assert.equal(recommendByTaste(db, { prefs: { maxPriceVnd: 10_000 } }).items.length, 0);
});

test('hiểu yêu cầu bằng AI: làm sạch kết quả hỏng, lỗi thì dùng luật, AI chỉ đọc hiểu còn xếp hạng do thuật toán', async () => {
  const ai = (out) => ({ enabled: true, generateJson: async () => out });
  const ok = await interpretRequest('cà phê đậm ít chua', {
    gemini: ai({ prefs: { kind: 'ca-phe', body: 5, edge: 1, brew: 'phin', maxPriceVnd: 200000 }, summary: 'Bạn thích cà phê đậm, ít chua.' }),
  });
  assert.deepEqual(ok.prefs, { kind: 'ca-phe', body: 5, edge: 1, brew: 'phin', maxPriceVnd: 200_000 });
  assert.equal(ok.source, 'gemini');

  const dirty = cleanPrefs({ kind: 'bia', body: 9, edge: '3', sweet: -1, aroma: 'nhiều', brew: 'lò vi sóng', maxPriceVnd: 5, extra: 'x' });
  assert.deepEqual(dirty, { edge: 3 });

  const failing = { enabled: true, generateJson: async () => Promise.reject(Object.assign(new Error('x'), { code: 'timeout' })) };
  const fallback = await interpretRequest('trà nhẹ dưới 300k', { gemini: failing });
  assert.deepEqual(
    { source: fallback.source, kind: fallback.prefs.kind, max: fallback.prefs.maxPriceVnd, error: fallback.aiError },
    { source: 'rules', kind: 'tra', max: 300_000, error: 'timeout' },
  );

  assert.equal((await interpretRequest('cà phê đậm', { gemini: ai({ prefs: {} }) })).source, 'rules'); // AI không rút được gì thì dùng luật
});

test('chatbot có AI: câu trả lời được viết hoa chữ đầu, bỏ đường dẫn, thẻ sản phẩm lấy từ cơ sở dữ liệu', async () => {
  const db = shop();
  const gemini = {
    enabled: true,
    generateJson: async () => ({ reply: 'mình gợi ý Espresso Sài Gòn, xem https://xau.example nhé', productIds: ['ca-phe-espresso', 'khong-co'] }),
  };
  const out = await reply(db, { message: 'sáng nay uống gì cho tỉnh' }, { gemini });
  assert.equal(out.source, 'gemini');
  assert.match(out.reply, /^Mình gợi ý Espresso Sài Gòn/);
  assert.doesNotMatch(out.reply, /http/);
  assert.deepEqual(
    out.cards.map((c) => c.id),
    ['ca-phe-espresso'],
  );
  assert.equal(out.cards[0].priceVnd, getProduct(db, 'ca-phe-espresso').priceVnd);
});
