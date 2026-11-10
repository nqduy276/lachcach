// Gemini: kiểm thử với máy chủ giả (không gọi mạng thật, không cần khóa). Kiểm tra dạng yêu cầu gửi đi, xử lý lỗi, che thông tin cá nhân,
// và trợ lý/gợi ý khi AI bật, lỗi, hoặc trả lời xấu.
import assert from 'node:assert/strict';
import test from 'node:test';

import { createApp } from '#backend/app.js';
import { AiError, createGemini, redact, stripLinks } from '#backend/services/gemini.js';
import { cleanPrefs, interpretRequest } from '#backend/services/recommend.js';
import { openDb } from '#database/connection.js';

const KEY = 'khoa-gia-chi-dung-trong-kiem-thu-0123456789';
const reply = (obj, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => (status === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] } : obj),
});

test('gemini: không có khóa thì tắt; có khóa thì gửi đúng dạng yêu cầu và không để khóa lọt vào nội dung', async () => {
  assert.equal(createGemini({ apiKey: '' }).enabled, false);
  await assert.rejects(
    () => createGemini({ apiKey: '' }).generateJson({ system: 's', messages: [{ role: 'user', text: 'x' }] }),
    (e) => e instanceof AiError && e.code === 'disabled',
  );

  const calls = [];
  const gemini = createGemini({ apiKey: KEY, fetchFn: async (url, init) => (calls.push({ url, init }), reply({ reply: 'chào' })) });
  assert.equal(gemini.enabled, true);
  assert.equal(gemini.model, 'gemini-3.5-flash-lite');
  const out = await gemini.generateJson({ system: 'Chỉ trả JSON.', messages: [{ role: 'user', text: 'xin chào' }], maxOutputTokens: 123 });
  assert.deepEqual(out, { reply: 'chào' });

  const { url, init } = calls[0];
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['x-goog-api-key'], KEY); // khóa chỉ nằm trong tiêu đề
  assert.ok(!url.includes(KEY) && !init.body.includes(KEY));
  const body = JSON.parse(init.body);
  assert.equal(body.systemInstruction.parts[0].text, 'Chỉ trả JSON.');
  assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: 'xin chào' }] }]);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.equal(body.generationConfig.maxOutputTokens, 123);
});

test('gemini: đọc được JSON bọc trong khối mã, bỏ phần "suy nghĩ", và xử lý các kiểu lỗi mà không lộ khóa', async () => {
  const wrap = (parts) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts } }] }) });
  const g = (fetchFn, extra = {}) => createGemini({ apiKey: KEY, fetchFn, log: () => {}, ...extra });
  const ask = (gemini) => gemini.generateJson({ system: 's', messages: [{ role: 'user', text: 'x' }] });

  assert.deepEqual(await ask(g(async () => wrap([{ text: '```json\n{"a":1}\n```' }]))), { a: 1 });
  assert.deepEqual(await ask(g(async () => wrap([{ text: 'nghĩ...', thought: true }, { text: '{"a":2}' }]))), { a: 2 });

  await assert.rejects(
    () => ask(g(async () => wrap([{ text: 'không phải json' }]))),
    (e) => e.code === 'bad_output',
  );
  await assert.rejects(
    () => ask(g(async () => wrap([]))),
    (e) => e.code === 'empty',
  );
  await assert.rejects(
    () => ask(g(async () => ({ ok: true, status: 200, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) }))),
    (e) => e.code === 'blocked',
  );

  // Lỗi HTTP: thông báo của Google có thể chứa khóa, nhưng không được lộ ra.
  const forbidden = g(async () => reply({ error: { message: `API key ${KEY} không hợp lệ` } }, 403));
  await assert.rejects(
    () => ask(forbidden),
    (e) => e.code === 'http_403' && !e.message.includes(KEY) && e.message.includes('***'),
  );

  // Chạm giới hạn 429: tạm nghỉ 60 giây, trong lúc đó không gọi thêm.
  let now = 1_000_000;
  let hits = 0;
  const limited = g(async () => (hits++, reply({ error: { message: 'quota' } }, 429)), { now: () => now });
  await assert.rejects(
    () => ask(limited),
    (e) => e.code === 'rate_limited',
  );
  await assert.rejects(
    () => ask(limited),
    (e) => e.code === 'cooldown',
  );
  assert.equal(hits, 1);
  now += 61_000;
  await assert.rejects(
    () => ask(limited),
    (e) => e.code === 'rate_limited',
  );
  assert.equal(hits, 2);

  // Quá thời gian chờ và lỗi mạng.
  await assert.rejects(
    () =>
      ask(
        g(
          (_url, init) =>
            new Promise((_res, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' })))),
          { timeoutMs: 20 },
        ),
      ),
    (e) => e.code === 'timeout',
  );
  await assert.rejects(
    () =>
      ask(
        g(async () => {
          throw new Error(`lỗi mạng với khóa ${KEY}`);
        }),
      ),
    (e) => e.code === 'network' && !e.message.includes(KEY),
  );
});

test('gemini: hạn mức theo ngày cho cả cửa hàng và cho từng địa chỉ', async () => {
  let now = Date.parse('2026-10-06T10:00:00Z');
  const g = createGemini({ apiKey: KEY, fetchFn: async () => reply({ ok: true }), dailyLimit: 3, perIpDailyLimit: 2, now: () => now, log: () => {} });
  const ask = (ip) => g.generateJson({ system: 's', messages: [{ role: 'user', text: 'x' }], ip });
  await ask('a');
  await ask('a');
  await assert.rejects(
    () => ask('a'),
    (e) => e.code === 'quota',
  ); // địa chỉ a hết 2 lượt
  await ask('b');
  await assert.rejects(
    () => ask('c'),
    (e) => e.code === 'quota',
  ); // cả cửa hàng hết 3 lượt
  now += 24 * 3600_000;
  await ask('c'); // sang ngày mới
  assert.equal(g.usage().total, 1);
});

test('che thông tin cá nhân trước khi gửi ra ngoài và bỏ đường dẫn khỏi câu trả lời của mô hình', () => {
  const masked = redact('Mình là lan@example.com, số 0912 345 678 hoặc +84912345678, đơn ORD-ABC123, mã LT-ABC234, ngân sách 1.000.000 đ, 200k');
  assert.ok(!/lan@|0912|84912|ABC123|ABC234/.test(masked));
  assert.match(masked, /\[email\]/);
  assert.match(masked, /1\.000\.000 đ/); // số tiền không bị che nhầm thành số điện thoại
  assert.match(masked, /200k/);
  assert.equal(stripLinks('Xem [tại đây](https://xau.example/a) hoặc https://xau.example/b và www.xau.example nhé'), 'Xem tại đây hoặc và nhé');
});

test('gợi ý bằng lời: làm sạch bộ gu do mô hình trả về, có AI thì dùng AI, lỗi hoặc rỗng thì quay về luật từ khóa', async () => {
  assert.deepEqual(cleanPrefs({ kind: 'ca-phe', body: 9, edge: '1', sweet: 2.6, aroma: 'x', brew: 'phin', maxPriceVnd: 200000 }), {
    kind: 'ca-phe',
    edge: 1,
    sweet: 3,
    brew: 'phin',
    maxPriceVnd: 200000,
  });
  assert.deepEqual(cleanPrefs({ kind: 'nuoc-ngot', brew: '__proto__', maxPriceVnd: 5 }), {});
  assert.deepEqual(cleanPrefs(null), {});

  const fake = (impl) => ({ enabled: true, model: 'giả', generateJson: impl });
  const ai = await interpretRequest('cho mình cà phê đậm ít chua tầm 200k', {
    gemini: fake(async () => ({ prefs: { kind: 'ca-phe', body: 5, edge: 1, maxPriceVnd: 200000, brew: null }, summary: 'Bạn thích cà phê đậm, ít chua.' })),
  });
  assert.equal(ai.source, 'gemini');
  assert.deepEqual(ai.prefs, { kind: 'ca-phe', body: 5, edge: 1, maxPriceVnd: 200000 });

  const failed = await interpretRequest('ca phe dam duoi 200k', {
    gemini: fake(async () => {
      throw new AiError('timeout', 'x');
    }),
  });
  assert.equal(failed.source, 'rules');
  assert.equal(failed.aiError, 'timeout');
  assert.deepEqual(failed.prefs, { kind: 'ca-phe', body: 5, maxPriceVnd: 200000 });
  assert.equal((await interpretRequest('ca phe dam', { gemini: fake(async () => ({ prefs: {} })) })).source, 'rules');
  assert.equal((await interpretRequest('ca phe dam', { gemini: null })).source, 'rules');
});

async function start(gemini) {
  const app = createApp({ db: openDb(':memory:'), gemini });
  const server = app.server();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  return { call, close: () => new Promise((r) => server.close(r)) };
}

test('trợ lý có AI: câu hỏi tự do đi qua Gemini, tra đơn và chuyển người thật thì không, mã sản phẩm lạ và đường dẫn bị loại', async () => {
  const sent = [];
  const gemini = {
    enabled: true,
    model: 'giả',
    generateJson: async (args) => {
      sent.push(args);
      return {
        reply: 'Mình gợi ý Robusta nhé, xem tại https://xau.example/mua hoặc [đây](http://xau.example).',
        productIds: ['ca-phe-robusta', 'khong-co-that', 7],
        suggestions: ['Phí giao hàng', 'x'.repeat(100), 5],
      };
    },
  };
  const s = await start(gemini);
  try {
    assert.deepEqual((await s.call('GET', '/api/health')).json.ai, { enabled: true, model: 'giả' });
    const chat = (message) => s.call('POST', '/api/chat', { message }).then((r) => r.json);

    const out = await chat('buổi sáng uống gì cho tỉnh táo mà không hồi hộp?');
    assert.equal(out.source, 'gemini');
    assert.equal(out.intent, 'ai');
    assert.ok(!/http|xau\.example/.test(out.reply));
    assert.deepEqual(
      out.cards.map((c) => c.id),
      ['ca-phe-robusta'],
    ); // mã không có trong cơ sở dữ liệu bị bỏ
    assert.equal(out.cards[0].priceVnd, 185000); // giá lấy từ cơ sở dữ liệu, không phải từ mô hình
    assert.equal(out.suggestions[0], 'Phí giao hàng');
    assert.ok(out.suggestions.every((x) => x.length <= 40));
    assert.ok(!('aiError' in out));

    // Gợi ý theo gu: lớp luật xếp hạng và đưa danh sách cho mô hình; thẻ theo đúng món mô hình chọn (giá vẫn lấy từ cơ sở dữ liệu).
    const rec = await chat('gợi ý cà phê đậm dưới 200k');
    assert.equal(rec.source, 'gemini');
    assert.equal(rec.intent, 'recommend');
    assert.ok(rec.cards.length > 0 && rec.cards.every((c) => c.priceVnd <= 200000));
    const prompt = sent.at(-1);
    assert.match(prompt.system, /CÂU TRẢ LỜI ĐÃ KIỂM CHỨNG/);
    assert.match(prompt.system, /ca-phe-robusta \| Robusta Buôn Ma Thuột/); // danh mục đi kèm

    // Tin nhắn gửi đi đã che email, số điện thoại, mã đơn; nằm trong thẻ <khach>, không lẫn vào chỉ dẫn hệ thống.
    sent.length = 0;
    await chat('liên hệ lan@example.com hoặc 0912345678 nhé, về chuyện cà phê ủ lạnh');
    const text = sent[0].messages.map((m) => m.text).join('\n');
    assert.ok(!/lan@example|0912345678/.test(text));
    assert.match(text, /<khach>[\s\S]*\[email\][\s\S]*<\/khach>/);
    assert.ok(!/lan@example|0912345678/.test(sent[0].system));
    assert.ok(sent[0].messages.every((m, i) => (i === 0 ? m.role === 'user' : m.role !== sent[0].messages[i - 1].role)));

    // Các ý định này không đi qua mô hình.
    sent.length = 0;
    for (const m of ['kiểm tra đơn ORD-ABC123', 'đơn ORD-ABC123 email a@b.vn', 'tôi muốn gặp nhân viên', 'xin chào'])
      assert.equal((await chat(m)).source, 'rules');
    assert.equal(sent.length, 0);
  } finally {
    await s.close();
  }
});

test('trợ lý khi AI lỗi hoặc trả lời hỏng: dùng lại câu trả lời theo luật, không báo lỗi cho khách', async () => {
  for (const impl of [
    async () => {
      throw new AiError('timeout', 'x');
    },
    async () => ({ reply: '   ' }),
    async () => 'không phải đối tượng',
    async () => ({ reply: 42 }),
  ]) {
    const s = await start({ enabled: true, model: 'giả', generateJson: impl });
    try {
      const out = await s.call('POST', '/api/chat', { message: 'phí giao hàng bao nhiêu' }).then((r) => r.json);
      assert.equal(out.source, 'rules');
      assert.equal(out.intent, 'shipping');
      assert.match(out.reply, /30\.000/);
      assert.ok(!('aiError' in out));
    } finally {
      await s.close();
    }
  }
});

test('gợi ý bằng lời qua API: AI đọc hiểu, thuật toán xếp hạng; không có AI vẫn chạy bằng luật', async () => {
  const s = await start({
    enabled: true,
    model: 'giả',
    generateJson: async () => ({ prefs: { kind: 'tra', body: 2, aroma: 5 }, summary: 'Bạn thích trà thanh nhẹ, thơm.' }),
  });
  try {
    const out = (await s.call('POST', '/api/recommend/taste', { text: 'một loại trà nhẹ nhàng, thơm thơm' })).json;
    assert.equal(out.interpreted.source, 'gemini');
    assert.equal(out.interpreted.summary, 'Bạn thích trà thanh nhẹ, thơm.');
    assert.deepEqual(out.interpreted.prefs, { kind: 'tra', body: 2, aroma: 5 });
    assert.ok(out.items.length > 0 && out.items.every((p) => p.category === 'tra'));
    assert.ok(out.items[0].score >= out.items.at(-1).score);
  } finally {
    await s.close();
  }
  const plain = await start(null);
  try {
    const out = (await plain.call('POST', '/api/recommend/taste', { text: 'ca phe dam duoi 200k' })).json;
    assert.equal(out.interpreted.source, 'rules');
    assert.ok(out.items.length > 0 && out.items.every((p) => p.category === 'ca-phe' && p.priceVnd <= 200000));
    assert.deepEqual((await plain.call('GET', '/api/health')).json.ai, { enabled: false, model: null });
  } finally {
    await plain.close();
  }
});
