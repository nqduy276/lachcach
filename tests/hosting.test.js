// Triển khai tách đôi (giao diện trên Vercel, máy chủ sau đường hầm): giới hạn tần suất theo khách thật và cấu hình chuyển tiếp.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { splitConfig, splitIgnore } from '../scripts/host/vercel-split.mjs';
import { start } from './backend/helpers.js';

test('sau proxy, giới hạn tần suất tính theo từng khách; không bật thì tiêu đề khách tự đặt bị bỏ qua', async () => {
  for (const [trustProxy, expected] of [
    [false, 429],
    [true, 401],
  ]) {
    const t = await start({ trustProxy });
    try {
      let last;
      for (let i = 1; i <= 9; i++)
        last = await t.call('POST', '/api/admin/login', { password: 'sai' }, { 'x-vercel-forwarded-for': `203.0.113.${i}`, 'x-forwarded-for': '198.51.100.1' });
      assert.equal(last.status, expected, `trustProxy=${trustProxy}`);
    } finally {
      await t.close();
    }
  }
});

test('cấu hình tách đôi: chuyển mọi đường dẫn của máy chủ ra ngoài, bỏ hàm Vercel, giữ tiêu đề bảo mật', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const next = splitConfig(config, 'https://may.mang.ts.net/thua');
  assert.equal(next.functions, undefined);
  assert.deepEqual(next.headers, config.headers);
  assert.equal(next.rewrites.length, config.rewrites.length);
  assert.deepEqual(next.rewrites[0], { source: '/api/:path*', destination: 'https://may.mang.ts.net/api/:path*' });
  for (const { destination } of next.rewrites) assert.ok(destination.startsWith('https://may.mang.ts.net/'), destination);
  assert.throws(() => splitConfig(config, 'http://may.mang.ts.net'), /https/);
});

test('sau proxy: sơ đồ trang dùng địa chỉ khách đang mở (x-forwarded-host), mỗi yêu cầu in một dòng không kèm phần sau dấu ?', async () => {
  const lines = [];
  const proxied = await start({ trustProxy: true, requestLog: (line) => lines.push(line) });
  const direct = await start();
  try {
    const headers = { 'x-forwarded-host': 'lachcach.vercel.app', 'x-forwarded-proto': 'https' };
    assert.match((await proxied.call('GET', '/sitemap.xml', undefined, headers)).text, /<loc>https:\/\/lachcach\.vercel\.app\/<\/loc>/);
    assert.doesNotMatch(
      (await direct.call('GET', '/sitemap.xml', undefined, headers)).text,
      /lachcach\.vercel\.app/,
      'không đứng sau proxy thì bỏ qua tiêu đề khách tự đặt',
    );
    await proxied.call('GET', '/api/orders/ORD-KHONGCO?email=an%40example.com');
    await new Promise((r) => setTimeout(r, 20));
    assert.match(lines.at(-1), /^\d\d:\d\d:\d\d GET \/api\/orders\/ORD-KHONGCO 404 \d+ms$/);
    assert.ok(!lines.some((l) => l.includes('example.com')), 'không in email trong nhật ký');
  } finally {
    await proxied.close();
    await direct.close();
  }
});

test('.vercelignore không cho tải khóa và cơ sở dữ liệu lên Vercel, kể cả sau khi tách đôi', () => {
  const ignore = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8');
  const lines = ignore.split('\n');
  for (const rule of ['.env', '.env.*', '!.env.example', 'database/data/']) assert.ok(lines.includes(rule), `thiếu ${rule}`);
  const split = splitIgnore(ignore);
  assert.ok(split.startsWith(ignore.trimEnd()) && split.endsWith('\napi/\n'));
  assert.equal(splitIgnore(split), split);
});
