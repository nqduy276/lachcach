// Kiểm thử đầu cuối cho cửa hàng bán thật (STORE_MODE=live) bằng trình duyệt thật: cửa hàng mới chưa điền thông tin thì chưa nhận đơn;
// điền xong thì khách đặt đơn chuyển khoản, thấy mã VietQR và tài khoản nhận tiền; chủ cửa hàng xác nhận tiền và giao hàng ở khu quản trị,
// trang đơn của khách đổi trạng thái; khách hủy một đơn COD thì tồn kho được trả lại.
// Chạy: npm run build && npm run e2e:live

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import puppeteer from 'puppeteer';

import { WEB } from '../../scripts/paths.mjs';

const ADMIN = 'e2e-live-pass-123';
const port = 9100 + Math.floor(Math.random() * 400);
const dir = mkdtempSync(join(tmpdir(), 'lachtach-e2e-live-'));
const dbFile = join(dir, 'live.db');
const server = spawn('node', ['--disable-warning=ExperimentalWarning', 'backend/server.js'], {
  cwd: WEB,
  env: { ...process.env, PORT: String(port), DB_PATH: dbFile, ADMIN_PASSWORD: ADMIN, STORE_MODE: 'live', GEMINI_API_KEY: '', ORDER_WEBHOOK_URL: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('http://localhost') && resolve());
  server.on('exit', (c) => reject(new Error(`server dừng mã ${c}`)));
  setTimeout(() => reject(new Error('server không khởi động')), 8000);
});
const base = `http://localhost:${port}`;

const api = async (method, path, body, token) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const stock = (id) => {
  const db = new DatabaseSync(dbFile, { readOnly: true });
  try {
    return db.prepare('SELECT stock FROM products WHERE id = ?').get(id).stock;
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
const clickText = (selector, text) =>
  page.evaluate((s, t) => [...document.querySelectorAll(s)].find((e) => e.textContent.includes(t))?.click(), selector, text);

/** Điền ô nhập theo id (sự kiện input để kho trạng thái của trang ghi nhận). */
const fillField = (id, value) =>
  page.evaluate(
    (i, v) => {
      const el = document.getElementById(i);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    id,
    value,
  );

async function checkout(method, { email, name }) {
  // Xóa giỏ cũ rồi tải mới trang để thanh toán bắt đầu lại từ bước 1 (giỏ hàng và các bước giữ trong trình duyệt).
  await page.goto(`${base}/?lan=${Date.now()}`, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${base}/?lan=${Date.now()}#/san-pham/ca-phe-robusta`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.buy-row');
  await clickText('button', 'Mua ngay');
  await page.waitForSelector('#f-email');
  await fillField('f-email', email);
  await fillField('f-fullName', name);
  await fillField('f-phone', '0912345678');
  await fillField('f-address', '45 Nguyễn Huệ, Quận 1');
  await fillField('f-city', 'TP. Hồ Chí Minh');
  await clickText('button', 'Tiếp tục tới vận chuyển');
  await page.waitForFunction(() => document.body.textContent.includes('Cách giao hàng'));
  await clickText('button', 'Tiếp tục tới thanh toán');
  await page.waitForSelector('input[name=method]');
  await page.click(`input[name=method][value=${method}]`);
  await wait(900);
  await clickText('button[type=submit]', 'Đặt hàng');
}

try {
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));

  await step('cửa hàng mới chưa điền thông tin: khách thấy "chưa nhận đơn" ở bước thanh toán', async () => {
    await page.goto(`${base}/#/san-pham/ca-phe-robusta`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.buy-row');
    await clickText('button', 'Mua ngay');
    await page.waitForSelector('#f-email');
    await fillField('f-email', 'thu@example.com');
    await fillField('f-fullName', 'Khách thử');
    await fillField('f-phone', '0912345678');
    await fillField('f-address', '1 Lê Lợi');
    await fillField('f-city', 'TP. Hồ Chí Minh');
    await clickText('button', 'Tiếp tục tới vận chuyển');
    await page.waitForFunction(() => document.body.textContent.includes('Cách giao hàng'));
    await clickText('button', 'Tiếp tục tới thanh toán');
    await page.waitForFunction(() => document.body.textContent.includes('Cửa hàng chưa nhận đơn'), { timeout: 6000 });
  });

  const { json: login } = await api('POST', '/api/admin/login', { password: ADMIN });
  await step('chủ cửa hàng điền thông tin pháp lý và tài khoản ngân hàng (qua API quản trị)', async () => {
    const saved = await api(
      'PUT',
      '/api/admin/settings',
      {
        legalName: 'Hộ kinh doanh thử',
        address: '12 Lê Lợi, Quận 1',
        phone: '0901234567',
        email: 'lienhe@example.com',
        taxId: '0312345678',
        bankEnabled: true,
        bankBin: '970436',
        accountNumber: '0123456789',
        accountName: 'nguyen van a',
        codEnabled: true,
        codFeeVnd: 15000,
      },
      login.token,
    );
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.json.issues, []);
  });

  let bankOrder;
  await step('khách đặt đơn chuyển khoản: thấy tài khoản nhận tiền, nội dung chuyển khoản và mã VietQR', async () => {
    await checkout('bank', { email: 'khach.bank@example.com', name: 'Trần Thị Chuyển' });
    await page.waitForFunction(() => location.hash.startsWith('#/don-hang/') && document.querySelector('.bank-panel'), { timeout: 8000 });
    bankOrder = await page.evaluate(() => location.hash.split('/')[2].split('?')[0]);
    const text = await page.$eval('.bank-panel', (e) => e.innerText);
    for (const part of ['Vietcombank', '0123456789', 'NGUYEN VAN A', bankOrder]) assert.ok(text.includes(part), `thiếu ${part} trên hướng dẫn chuyển khoản`);
    const qr = await page.$eval('.bank-qr', (img) => img.src);
    assert.match(qr, /^https:\/\/img\.vietqr\.io\/image\/970436-0123456789-compact2\.png\?amount=215000&addInfo=/);
    assert.equal(await page.$eval('.live-order .chip-state', (e) => e.textContent), 'Chờ chuyển khoản');
  });

  await step('chủ cửa hàng xác nhận tiền và giao hàng ở khu quản trị: trang đơn của khách đổi sang "Đang giao hàng" kèm mã vận đơn', async () => {
    const admin = await browser.newPage();
    await admin.setViewport({ width: 1280, height: 900 });
    try {
      await admin.goto(`${base}/#/quan-tri/don-hang`, { waitUntil: 'networkidle0' });
      await admin.waitForSelector('#admin-pass');
      await admin.type('#admin-pass', ADMIN);
      await admin.keyboard.press('Enter');
      await admin.waitForFunction((id) => document.body.textContent.includes(id), { timeout: 8000 }, bankOrder);
      // Bảng đơn được vẽ lại vài lần ngay sau khi đăng nhập: bấm lại cho tới khi nút kế tiếp hiện ra.
      await admin.waitForFunction(
        () => {
          const buttons = [...document.querySelectorAll('button')];
          buttons.find((b) => b.textContent.trim() === 'Đã nhận tiền')?.click();
          return buttons.some((b) => b.textContent.trim() === 'Giao cho vận chuyển');
        },
        { polling: 500, timeout: 12000 },
      );
      await admin.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Giao cho vận chuyển').click());
      await admin.waitForSelector('dialog[open] #ask-carrier');
      await admin.type('#ask-carrier', 'Viettel Post');
      await admin.type('#ask-tracking', 'VTP0001');
      await admin.keyboard.press('Enter');
      await admin.waitForFunction(() => document.body.textContent.includes('Đang giao hàng'), { timeout: 8000 });
    } catch (error) {
      console.error((await admin.evaluate(() => document.querySelector('main')?.innerText.slice(-700)).catch(() => '')) ?? '');
      throw error;
    } finally {
      await admin.close();
    }
    await page.goto(`${base}/#/don-hang/${bankOrder}`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.querySelector('.live-order')?.textContent.includes('VTP0001'), { timeout: 8000 });
    assert.equal(await page.$eval('.live-order .panel-head .chip-state', (e) => e.textContent), 'Đang giao hàng');
    assert.equal(await page.$('.bank-panel'), null, 'đã nhận tiền thì không còn hướng dẫn chuyển khoản');
  });

  await step('khách đặt đơn COD (cộng phí thu hộ), rồi tự hủy: tồn kho được trả lại', async () => {
    const before = stock('ca-phe-robusta');
    await checkout('cod', { email: 'khach.cod@example.com', name: 'Lê Văn Nhận' });
    await page.waitForFunction(() => location.hash.startsWith('#/don-hang/') && document.querySelector('.live-order .summary'), { timeout: 8000 });
    assert.ok((await page.$eval('.live-order .summary .totals', (e) => e.innerText)).includes('Phí thu hộ (COD)'));
    assert.equal(stock('ca-phe-robusta'), before - 1);
    page.once('dialog', (d) => d.accept());
    await clickText('button', 'Hủy đơn');
    await page.waitForFunction(() => document.querySelector('.live-order')?.textContent.includes('Đơn đã hủy'), { timeout: 8000 });
    assert.equal(stock('ca-phe-robusta'), before);
  });

  assert.deepEqual(errors, [], `lỗi trên trang: ${errors.join(' | ')}`);
  console.log(`\nĐạt ${results.length} bước.`);
} catch (error) {
  console.error('\n✖ Thất bại:', error.message);
  const where = await page?.evaluate(() => `${location.hash}\n${document.querySelector('main')?.innerText.slice(0, 600)}`).catch(() => '');
  if (where) console.error(where);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
