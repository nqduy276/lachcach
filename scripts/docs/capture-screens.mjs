// npm run screens
//
// Chụp ảnh giao diện thật của bản dựng (thư mục dist) để dùng cho báo cáo và slide: tai-lieu/anh-chup/*.jpg.
// Phục vụ dist bằng một máy chủ tĩnh tạm thời, mở bằng Chrome không giao diện của Puppeteer (đã có sẵn trong cây
// phụ thuộc do Mermaid CLI kéo theo), tạo sẵn giỏ hàng và thông tin giao hàng để chụp các bước thanh toán.
// Cần chạy `npm run build` trước.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import puppeteer from 'puppeteer';

import { DIRS } from '../paths.mjs';

const root = DIRS.web;
const dist = join(root, 'dist');
const out = DIRS.shots;
if (!existsSync(join(dist, 'index.html'))) {
  console.error('Chưa có dist: chạy `npm run build` trước.');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (/\.(jpg|png)$/.test(f)) rmSync(join(out, f));

// Chụp bằng máy chủ thật (backend/): có trợ lý, tài khoản khách và ưu đãi cá nhân, đơn lưu vào cơ sở dữ liệu tạm, đăng nhập quản trị. Máy chủ phục vụ luôn thư mục dist.
// Có GEMINI_API_KEY trong môi trường (hoặc tệp .env) thì ảnh trợ lý là câu trả lời thật của Gemini cho hai câu hỏi cố định; không có thì là trợ lý theo luật.
const PORT = 4174;
const tmp = mkdtempSync(join(tmpdir(), 'lachtach-anh-chup-'));
const apiServer = spawn('node', ['--disable-warning=ExperimentalWarning', 'backend/server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), DB_PATH: join(tmp, 'anh-chup.db'), ADMIN_PASSWORD: 'anh-chup' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  apiServer.stdout.on('data', (d) => String(d).includes('http://localhost') && resolve());
  apiServer.on('exit', (c) => reject(new Error(`Máy chủ dừng, mã ${c}`)));
  setTimeout(() => reject(new Error('Máy chủ không khởi động được')), 8000);
});
const BASE = `http://localhost:${PORT}`;
const server = { close: () => apiServer.kill('SIGTERM') };

// Hai tài khoản khách cho ảnh chụp (cơ sở dữ liệu tạm, bỏ đi sau khi chụp): một khách mới (thấy ưu đãi "Chào bạn mới" ở giỏ hàng) và một thành viên Bạc đã có đơn.
const call = async (method, path, body, token) => {
  const res = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${json?.error?.message}`);
  return json;
};
const PASSWORD = 'anh-chup-mat-khau';
const persona = await call('POST', '/api/auth/register', { email: 'minh.anh@example.com', password: PASSWORD, fullName: 'Nguyễn Minh Anh' });
const member = await call('POST', '/api/auth/register', { email: 'lan.huong@example.com', password: PASSWORD, fullName: 'Trần Lan Hương' });
const memberInfo = { fullName: 'Trần Lan Hương', phone: '0912345678', address: '8 Trần Phú, Hải Châu', city: 'Đà Nẵng' };
await call('PATCH', '/api/auth/me', memberInfo, member.token);
for (const [id, lines] of [['ORD-ANH001', [{ id: 'tra-shan-tuyet', qty: 2 }, { id: 'phin-inox', qty: 1 }]], ['ORD-ANH002', [{ id: 'ca-phe-arabica', qty: 2 }, { id: 'tra-o-long', qty: 1 }]]]) {
  await call('POST', '/api/orders', { orderId: id, lines, shipping: 'standard', customer: { email: 'lan.huong@example.com', ...memberInfo }, payment: { method: 'card', state: 'CAPTURED', last4: '4242' } }, member.token);
}
await call('PATCH', '/api/auth/me', { fullName: 'Nguyễn Minh Anh' }, persona.token);

const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// isolated: cửa sổ riêng (không dùng chung localStorage với các trang khác), để chụp khách chưa đăng nhập hoặc một tài khoản khác
async function newPage({ width = 1440, height = 900, scale = 1, mobile = false, state = null, token = null, isolated = false } = {}) {
  const page = await (isolated ? (await browser.createBrowserContext()).newPage() : browser.newPage());
  await page.setViewport({ width, height, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile });
  // Giảm chuyển động để ảnh ổn định: nội dung hiện ngay, không chờ cuộn tới.
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument((s, t) => {
    if (s && !localStorage.getItem('lachtach:v1')) localStorage.setItem('lachtach:v1', JSON.stringify(s));
    if (t && !localStorage.getItem('lachtach:customer-token')) localStorage.setItem('lachtach:customer-token', t);
  }, state, token);
  return page;
}

const shot = async (page, name, { full = false, clip = null, keepScroll = false } = {}) => {
  await wait(700);
  if (!full && !clip && !keepScroll) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 82, fullPage: full, clip: clip ?? undefined });
  console.log('  ', name);
};

const go = async (page, hash) => {
  await page.goto(`${BASE}/#${hash}`, { waitUntil: 'networkidle0' });
  await page.reload({ waitUntil: 'networkidle0' });
};

const CART_STATE = {
  cart: [{ id: 'ca-phe-robusta', variant: 'Xay pha phin', qty: 2 }, { id: 'phin-inox', variant: '', qty: 1 }, { id: 'tra-o-long', variant: '', qty: 1 }],
  info: { email: 'minh.anh@example.com', fullName: 'Nguyễn Minh Anh', phone: '0901234567', address: '25 Lê Lợi, Quận 1', city: 'TP. Hồ Chí Minh' },
  country: 'VN',
  wishlist: ['tra-sen'],
  orders: [],
  promo: 'LACHTACH10',
  shipping: 'standard',
};

console.log('Chụp giao diện cửa hàng (máy tính)');
let page = await newPage({ state: CART_STATE, token: persona.token });
await go(page, '/');
await shot(page, 'cua-hang-trang-chu');
await shot(page, 'cua-hang-trang-chu-day-du', { full: true });
// Trợ lý trò chuyện: hỏi gợi ý theo gu và phí giao hàng
await page.waitForSelector('.chat-toggle', { timeout: 8000 });
await page.click('.chat-toggle');
for (const q of ['Gợi ý cho mình cà phê đậm dưới 200k', 'Phí giao hàng thế nào?']) {
  await page.type('.chat-input', q);
  await page.keyboard.press('Enter');
  await wait(300);
  await page.waitForFunction(() => !document.querySelector('.chat-msg.is-typing'), { timeout: 20000 }); // chờ Gemini trả lời xong
}
await wait(600);
await shot(page, 'cua-hang-tro-ly', { keepScroll: true });
await page.keyboard.press('Escape');
// Mục "Từ vườn" của trang chủ: ba ảnh thật kèm dòng ghi nguồn
const terroir = await page.evaluateHandle(() => document.querySelector('.terroir-grid').closest('section'));
await terroir.asElement().scrollIntoView();
await page.evaluate(() => document.querySelectorAll('.topbar, .site-header').forEach((e) => { e.style.visibility = 'hidden'; }));
await wait(900);
await terroir.asElement().screenshot({ path: join(out, 'cua-hang-tu-vuon.jpg'), type: 'jpeg', quality: 84 });
await page.evaluate(() => document.querySelectorAll('.topbar, .site-header').forEach((e) => { e.style.visibility = ''; }));
console.log('   cua-hang-tu-vuon');
await go(page, '/cua-hang');
await shot(page, 'cua-hang-danh-sach');
await go(page, '/cua-hang?cat=tra');
await shot(page, 'cua-hang-nhom-tra');
await go(page, '/gioi-thieu');
await shot(page, 'cau-chuyen', { full: true });
await go(page, '/san-pham/ca-phe-arabica');
await page.waitForSelector('.share-bar:not([hidden])', { timeout: 8000 }).catch(() => {});
await shot(page, 'cua-hang-san-pham');
const share = await page.$('.share-bar:not([hidden])');
await share?.screenshot({ path: join(out, 'cua-hang-chia-se.jpg'), type: 'jpeg', quality: 84 });
console.log('   cua-hang-chia-se');
await shot(page, 'cua-hang-san-pham-day-du', { full: true });
await go(page, '/gio-hang');
await shot(page, 'cua-hang-gio-hang');
// Giỏ hàng không mã giảm giá: thấy rõ ưu đãi "Chào bạn mới" do máy chủ tính và phần giải thích.
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('lachtach:v1')); s.promo = ''; localStorage.setItem('lachtach:v1', JSON.stringify(s)); });
await go(page, '/gio-hang');
await page.waitForFunction(() => document.querySelector('.totals')?.textContent.includes('Chào bạn mới'), { timeout: 8000 });
await page.evaluate(() => document.querySelector('.personal-note')?.setAttribute('open', ''));
await shot(page, 'cua-hang-gio-hang-uu-dai');
// Khách chưa đăng nhập: không có ưu đãi cá nhân, được mời đăng nhập hoặc tạo tài khoản
const guest = await newPage({ state: { ...CART_STATE, promo: '' }, isolated: true });
await go(guest, '/gio-hang');
await guest.waitForSelector('.personal-invite', { timeout: 8000 });
await shot(guest, 'cua-hang-gio-hang-khach');
// Trợ lý với khách chưa đăng nhập: không lưu lịch sử, khung không có nút xóa (khách đã đăng nhập thì có lịch sử theo tài khoản, ảnh "cua-hang-tro-ly")
await go(guest, '/');
await guest.waitForSelector('.chat-toggle', { timeout: 8000 });
await guest.click('.chat-toggle');
await guest.type('.chat-input', 'Phí giao hàng thế nào?');
await guest.keyboard.press('Enter');
await wait(300);
await guest.waitForFunction(() => !document.querySelector('.chat-msg.is-typing'), { timeout: 20000 });
await wait(600);
await shot(guest, 'cua-hang-tro-ly-khach', { keepScroll: true });
await guest.keyboard.press('Escape');
await go(guest, '/gio-hang');
await go(guest, '/tai-khoan');
await guest.waitForSelector('form.auth-card', { timeout: 8000 });
await shot(guest, 'tai-khoan-dang-nhap');
await guest.close();
// Thành viên Bạc: hạng, mã giới thiệu, thông tin giao hàng và đơn đã đặt (đọc từ máy chủ)
const vip = await newPage({ token: member.token, isolated: true });
await go(vip, '/tai-khoan');
await vip.waitForFunction(() => document.querySelector('.account-dash')?.textContent.includes('ORD-ANH001'), { timeout: 10000 });
await shot(vip, 'tai-khoan-thanh-vien');
await shot(vip, 'tai-khoan-thanh-vien-day-du', { full: true });
await vip.close();
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('lachtach:v1')); s.promo = 'LACHTACH10'; localStorage.setItem('lachtach:v1', JSON.stringify(s)); });
await go(page, '/thanh-toan');
await shot(page, 'thanh-toan-1-thong-tin');
await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
await shot(page, 'thanh-toan-2-van-chuyen');
await page.evaluate(() => document.querySelector('form.panel').requestSubmit());
await shot(page, 'thanh-toan-3-phuong-thuc');
await go(page, '/chon-gu');
await page.evaluate(async () => {
  for (const i of [0, 0, 0, 1]) {
    document.querySelectorAll('.quiz-option')[i].click();
    await new Promise((r) => setTimeout(r, 150));
  }
});
await shot(page, 'cua-hang-chon-gu');
// Kể bằng lời: câu nói tự do được đọc hiểu thành gu rồi xếp hạng (có khóa Gemini thì do Gemini đọc, không thì đọc bằng từ khóa)
await go(page, '/chon-gu');
await page.waitForSelector('#free-text', { timeout: 8000 });
await page.type('#free-text', 'Một loại trà thơm nhẹ để uống buổi tối, tầm 150 nghìn');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.quiz-results'), { timeout: 25000 });
await shot(page, 'cua-hang-chon-gu-ke-bang-loi');

// Trang Bộ nhận diện: chụp từng mục (logo, màu và chữ; biểu tượng; hình sản phẩm) thành ảnh riêng cho báo cáo.
await go(page, '/nhan-dien');
await wait(900);
await page.evaluate(() => document.querySelectorAll('.topbar, .site-header').forEach((e) => { e.style.display = 'none'; }));
const sections = await page.$$('.nd-section');
const top = await page.evaluate(() => {
  const last = document.querySelectorAll('.nd-section')[3].getBoundingClientRect();
  return { height: Math.ceil(last.bottom + scrollY + 24) };
});
await shot(page, 'bo-nhan-dien', { clip: { x: 0, y: 0, width: 1440, height: top.height } });
for (const [index, name] of [[0, 'bo-nhan-dien-logo'], [4, 'bo-nhan-dien-bieu-tuong'], [5, 'bo-nhan-dien-hinh-san-pham']]) {
  await sections[index].scrollIntoView();
  await wait(500);
  await sections[index].screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 84 });
  console.log('  ', name);
}
await page.close();

console.log('Chụp bước thanh toán có OTP và đơn hàng');
page = await newPage({ state: CART_STATE, token: persona.token });
await go(page, '/thanh-toan');
await page.evaluate(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('form.panel').requestSubmit();
  await w(300);
  document.querySelector('form.panel').requestSubmit();
  await w(300);
  const pan = document.querySelector('#f-pan');
  pan.value = '4000 0027 6000 3184';
  pan.dispatchEvent(new Event('input', { bubbles: true }));
  await w(100);
  document.querySelector('form.panel').requestSubmit();
});
await page.waitForSelector('dialog.gate[open], dialog[open] .gate-body', { timeout: 15000 }).catch(() => {});
await wait(900);
await shot(page, 'thanh-toan-otp');
await page.evaluate(async () => {
  const input = document.querySelector('#otp');
  if (input) {
    input.value = '123456';
    input.closest('form').requestSubmit();
  }
});
await page.waitForFunction(() => location.hash.startsWith('#/don-hang/'), { timeout: 20000 }).catch(() => {});
await wait(1200);
await shot(page, 'don-hang-thanh-cong');
await page.close();

console.log('Chụp khu quản trị (đăng nhập, nạp dữ liệu mẫu vào cơ sở dữ liệu)');
page = await newPage({ state: CART_STATE });
await go(page, '/quan-tri');
await page.waitForSelector('#admin-pass', { timeout: 8000 });
await shot(page, 'quan-tri-dang-nhap');
await page.type('#admin-pass', 'anh-chup');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.admin-gate')?.textContent.includes('Đã đăng nhập'), { timeout: 10000 });
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Nạp dữ liệu mẫu'))?.click());
await page.waitForFunction(() => document.body.textContent.includes('khách trong cơ sở dữ liệu'), { timeout: 30000 });
await wait(900);
await shot(page, 'quan-tri-tong-quan');
await shot(page, 'quan-tri-tong-quan-day-du', { full: true });
const customers = await page.evaluateHandle(() => [...document.querySelectorAll('section.admin-panel')].find((e) => e.querySelector('h2')?.textContent === 'Khách hàng'));
await customers.asElement()?.screenshot({ path: join(out, 'quan-tri-khach-hang.jpg'), type: 'jpeg', quality: 84 });
console.log('   quan-tri-khach-hang');
await go(page, '/quan-tri/san-pham');
await shot(page, 'quan-tri-san-pham');
await go(page, '/quan-tri/don-hang');
await shot(page, 'quan-tri-don-hang');
await page.close();

console.log('Chụp bản điện thoại');
page = await newPage({ width: 390, height: 844, scale: 2, mobile: true, state: CART_STATE, token: persona.token });
await go(page, '/');
await shot(page, 'dien-thoai-trang-chu');
await go(page, '/san-pham/tra-o-long');
await shot(page, 'dien-thoai-san-pham');
await go(page, '/thanh-toan');
await shot(page, 'dien-thoai-thanh-toan');
await page.close();

console.log('Chụp trang Cách hoạt động và hậu trường');
page = await newPage({ state: CART_STATE });
await page.goto(`${BASE}/cach-hoat-dong.html#/demo`, { waitUntil: 'networkidle0' });
await shot(page, 'cach-hoat-dong-demo');
// Chạy trọn luồng thẻ (kịch bản mặc định: thành công, xác thực ngầm) rồi chụp khu sơ đồ tuần tự đã vẽ xong.
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('Thanh toán')).click());
await wait(26000);
await page.evaluate(() => document.querySelector('.stage')?.scrollIntoView());
await shot(page, 'cach-hoat-dong-the', { keepScroll: true });
for (const [hash, name] of [['#/phi', 'cach-hoat-dong-phi'], ['#/co-che', 'cach-hoat-dong-co-che'], ['#/co-che/03-paypal', 'cach-hoat-dong-paypal'], ['#/co-che/05-vietqr-va-chuyen-khoan-nhanh', 'cach-hoat-dong-vietqr'], ['#/so-do', 'cach-hoat-dong-so-do']]) {
  await page.goto(`${BASE}/cach-hoat-dong.html${hash}`, { waitUntil: 'networkidle0' });
  await page.reload({ waitUntil: 'networkidle0' });
  await shot(page, name);
}
await go(page, '/');
await page.keyboard.down('Alt');
await page.keyboard.down('Shift');
await page.keyboard.press('KeyH');
await page.keyboard.up('Shift');
await page.keyboard.up('Alt');
await shot(page, 'hau-truong');
await page.close();

await browser.close();
server.close();
console.log(`Xong. Ảnh nằm trong ${out}`);
