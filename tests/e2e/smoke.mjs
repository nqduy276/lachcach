// Kiểm thử đầu cuối bằng trình duyệt thật (Puppeteer): máy chủ chạy thật với cơ sở dữ liệu tạm, giao diện là bản dựng trong dist/.
// Chạy: npm run build && npm run e2e. Đi qua: trợ lý trò chuyện, khách chưa đăng nhập, tạo tài khoản, giỏ hàng có ưu đãi khách mới,
// thanh toán bằng tài khoản, đơn lưu vào cơ sở dữ liệu và hiện ở trang tài khoản, mã giới thiệu, đăng nhập lại khi email đã có tài khoản,
// đăng nhập quản trị và dashboard từ cơ sở dữ liệu; lịch sử trò chuyện chỉ lưu cho tài khoản (khách chưa đăng nhập không để lại tin nào).
// Không gọi Gemini thật (khóa bị bỏ trống cho máy chủ thử).

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import puppeteer from 'puppeteer';
import { WEB } from '../../scripts/paths.mjs';

const port = 8700 + Math.floor(Math.random() * 200);
const dir = mkdtempSync(join(tmpdir(), 'lachtach-e2e-'));
const server = spawn('node', ['--disable-warning=ExperimentalWarning', 'server/index.js'], { cwd: WEB, env: { ...process.env, PORT: String(port), DB_PATH: join(dir, 'e2e.db'), ADMIN_PASSWORD: 'e2e-pass', GEMINI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('http://localhost') && resolve());
  server.on('exit', (c) => reject(new Error(`server dừng mã ${c}`)));
  setTimeout(() => reject(new Error('server không khởi động')), 8000);
});
const base = `http://localhost:${port}`;
// Đọc thẳng tệp cơ sở dữ liệu của máy chủ thử để kiểm tra cái gì đã (không) được lưu.
const storedChat = () => {
  const db = new DatabaseSync(join(dir, 'e2e.db'), { readOnly: true });
  try {
    return db.prepare('SELECT COUNT(*) AS n FROM chat_messages').get().n;
  } finally {
    db.close();
  }
};
const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
const results = [];
let page;
const step = async (name, fn) => {
  await fn();
  results.push(name);
  console.log('  ✔', name);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));

  await step('trang chủ mở được và hiện nút trợ lý khi có máy chủ', async () => {
    await page.goto(`${base}/#/`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.chat-toggle', { timeout: 6000 });
  });

  await step('trợ lý gợi ý cà phê đậm và trả lời phí giao hàng', async () => {
    await page.click('.chat-toggle');
    await page.type('.chat-input', 'gợi ý cà phê đậm dưới 200k');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.chat-cards li', { timeout: 6000 });
    const cards = await page.$$eval('.chat-cards li', (l) => l.length);
    assert.ok(cards >= 1);
    await page.type('.chat-input', 'phí giao hàng');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.chat-log')?.textContent.includes('miễn phí giao tiêu chuẩn'), { timeout: 6000 });
    // Khách chưa đăng nhập: khung nói rõ không lưu, và cơ sở dữ liệu không có tin nào.
    assert.ok((await page.$eval('.chat-note', (n) => n.textContent)).includes('Chưa đăng nhập nên không lưu lịch sử'));
    assert.equal(storedChat(), 0);
    await page.keyboard.press('Escape');
  });

  const type = async (id, value) => {
    await page.focus(`#f-${id}`);
    await page.$eval(`#f-${id}`, (el) => el.select()); // chọn hết chữ đang có (thông tin giao hàng được lưu từ đơn trước)
    await page.type(`#f-${id}`, value);
  };
  const addToCart = async () => {
    await page.goto(`${base}/#/san-pham/ca-phe-robusta`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Thêm vào giỏ')), { timeout: 6000 });
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Thêm vào giỏ'))?.click());
    await wait(900);
    await page.evaluate(() => document.querySelector('dialog.drawer')?.close()); // ngăn kéo giỏ hàng tự mở sau khi thêm; đóng lại để gõ được vào trang
  };

  await step('khách chưa đăng nhập: giỏ hàng không có ưu đãi cá nhân và mời đăng nhập', async () => {
    await addToCart();
    await page.goto(`${base}/#/gio-hang`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.personal-invite', { timeout: 6000 });
    assert.ok(!(await page.evaluate(() => document.querySelector('.totals').textContent)).includes('Chào bạn mới'));
  });

  await step('tạo tài khoản: chuyển về giỏ hàng và thấy ưu đãi "Chào bạn mới"', async () => {
    // bấm bằng mã (nút trợ lý cố định ở góc có thể che mất liên kết ở màn hình thấp)
    await page.evaluate(() => document.querySelector('.personal-invite a[href*="dang-ky=1"]').click());
    await page.waitForSelector('#f-fullName', { timeout: 6000 });
    await type('fullName', 'Nguyễn E Hai');
    await type('email', 'e2e@example.com');
    await type('password', 'mat-khau-e2e-an-toan');
    await page.evaluate(() => document.querySelector('form.auth-card').requestSubmit());
    await page.waitForFunction(() => location.hash.startsWith('#/gio-hang'), { timeout: 8000 });
    await page.waitForFunction(() => document.querySelector('.totals')?.textContent.includes('Chào bạn mới'), { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.querySelector('.account-dot')?.hidden), false);
  });

  await step('thanh toán ba bước với tài khoản: thông tin điền sẵn, đơn lưu vào cơ sở dữ liệu và có mã giới thiệu', async () => {
    await page.goto(`${base}/#/thanh-toan`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#f-email', { timeout: 6000 });
    assert.equal(await page.evaluate(() => document.querySelector('#f-email').readOnly), true);
    assert.equal(await page.evaluate(() => document.querySelector('#f-email').value), 'e2e@example.com');
    assert.equal(await page.evaluate(() => document.querySelector('#f-fullName').value), 'Nguyễn E Hai');
    await type('phone', '0901234567');
    await type('address', '1 Lê Lợi');
    await type('city', 'Hà Nội');
    await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
    await page.waitForSelector('input[name="shipping"], .choice', { timeout: 4000 });
    await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
    await page.waitForSelector('input[name="method"]', { timeout: 4000 });
    await wait(500);
    await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
    await page.waitForFunction(() => location.hash.startsWith('#/don-hang/'), { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.referral')?.textContent.includes('LT-'), { timeout: 8000 });
  });

  await step('đơn nằm trong cơ sở dữ liệu và hiện ở trang tài khoản (đọc từ máy chủ)', async () => {
    const id = await page.evaluate(() => location.hash.match(/don-hang\/([^?]+)/)[1]);
    const token = await page.evaluate(() => localStorage.getItem('lachtach:customer-token'));
    const auth = { authorization: `Bearer ${token}` };
    const res = await (await fetch(`${base}/api/orders/${id}`, { headers: auth })).json();
    assert.equal(res.order.id, id);
    assert.ok(res.order.pricing.personalDiscountVnd > 0);
    assert.equal((await fetch(`${base}/api/orders/${id}?email=e2e@example.com`)).status, 200);
    assert.equal((await (await fetch(`${base}/api/auth/me`, { headers: auth })).json()).account.orders, 1);
    await page.goto(`${base}/#/tai-khoan`, { waitUntil: 'networkidle0' });
    await page.waitForFunction((orderId) => document.querySelector('.account-dash')?.textContent.includes(orderId), { timeout: 8000 }, id);
    assert.ok((await page.evaluate(() => document.querySelector('.tier-card').textContent)).includes('Thành viên'));
  });

  await step('trợ lý theo tài khoản: gọi tên, lưu lịch sử, tải lại trang vẫn thấy', async () => {
    await page.click('.chat-toggle');
    await page.waitForFunction(() => document.querySelector('.chat-note')?.textContent.includes('Lịch sử lưu 30 ngày'), { timeout: 6000 });
    await page.type('.chat-input', 'xin chào');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.chat-log')?.textContent.includes('Chào Hai,'), { timeout: 6000 });
    assert.equal(storedChat(), 2); // một câu hỏi và một câu trả lời, của tài khoản này
    await page.reload({ waitUntil: 'networkidle0' });
    await page.click('.chat-toggle');
    await page.waitForFunction(() => [...document.querySelectorAll('.chat-msg.is-user')].some((m) => m.textContent.includes('xin chào')), { timeout: 6000 });
    await page.keyboard.press('Escape');
  });

  await step('đăng xuất rồi mua bằng email đã có tài khoản: được mời đăng nhập, đăng nhập lại thấy hạng', async () => {
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Đăng xuất')?.click());
    await page.waitForSelector('form.auth-card', { timeout: 6000 });
    // Đăng xuất thì khung trò chuyện trống: người dùng máy này không thấy cuộc trò chuyện của tài khoản vừa thoát.
    await page.click('.chat-toggle');
    await page.waitForFunction(() => document.querySelector('.chat-note')?.textContent.includes('Chưa đăng nhập'), { timeout: 6000 });
    assert.equal(await page.$$eval('.chat-msg.is-user', (l) => l.length), 0);
    await page.keyboard.press('Escape');
    await addToCart();
    await page.goto(`${base}/#/thanh-toan`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#f-email', { timeout: 6000 });
    await type('email', 'e2e@example.com');
    await type('fullName', 'Nguyễn E Hai');
    await type('phone', '0901234567');
    await type('address', '1 Lê Lợi');
    await type('city', 'Hà Nội');
    await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
    await page.waitForFunction(() => document.querySelector('.banner.is-bad')?.textContent.includes('đã có tài khoản'), { timeout: 6000 });
    await page.evaluate(() => document.querySelector('.banner.is-bad a[href*="tai-khoan"]').click());
    await page.waitForSelector('#f-email', { timeout: 6000 });
    await type('email', 'e2e@example.com');
    await type('password', 'mat-khau-e2e-an-toan');
    await page.evaluate(() => document.querySelector('form.auth-card').requestSubmit());
    await page.waitForFunction(() => location.hash.startsWith('#/thanh-toan'), { timeout: 8000 });
  });

  await step('quản trị: đăng nhập, nạp dữ liệu mẫu, dashboard đọc từ cơ sở dữ liệu', async () => {
    await page.goto(`${base}/#/quan-tri`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#admin-pass', { timeout: 6000 });
    await page.type('#admin-pass', 'e2e-pass');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.admin-gate')?.textContent.includes('Đã đăng nhập'), { timeout: 8000 });
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Nạp dữ liệu mẫu'))?.click());
    await page.waitForFunction(() => document.querySelector('.kpis')?.textContent.includes('Doanh thu') && document.body.textContent.includes('khách trong cơ sở dữ liệu'), { timeout: 20000 });
  });

  assert.deepEqual(errors, [], `lỗi trên trang: ${errors.join(' | ')}`);
  console.log(`\nĐạt ${results.length} bước.`);
} catch (error) {
  console.error('\n✖ Thất bại:', error.message);
  // Cho biết trang đang ở đâu và hiện gì để dễ tìm nguyên nhân
  const where = await page?.evaluate(() => `${location.hash}\n${document.querySelector('main')?.innerText.slice(0, 600)}`).catch(() => '');
  if (where) console.error(where);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
