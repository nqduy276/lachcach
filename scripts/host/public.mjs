// npm run host:public: đưa máy chủ đang chạy trên máy này (npm run host) ra mạng và cho trang trên Vercel gọi tới nó.
//   1. kiểm tra máy chủ đang trả lời ở 127.0.0.1:8787
//   2. mở đường hầm Cloudflare (cloudflared, không cần tài khoản), chờ tới khi gọi được máy chủ qua đường hầm
//   3. chép mã nguồn ra thư mục tạm, đổi vercel.json để /api và các đường dẫn của máy chủ đi qua đường hầm, rồi `vercel deploy --prod`
// Đường hầm nhanh của Cloudflare đổi địa chỉ mỗi lần mở, nên mỗi lần chạy lệnh này Vercel được triển khai lại theo địa chỉ mới.
// Ctrl+C đóng đường hầm; khi đó trang trên Vercel vẫn mở được nhưng chạy ở chế độ trình duyệt (không tài khoản, không lưu đơn).
// Cần: cloudflared, Vercel CLI đã đăng nhập, và thư mục này đã nối với dự án Vercel (`vercel link`, một lần).

import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

import { WEB } from '../paths.mjs';
import { splitConfig, splitIgnore } from './vercel-split.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const LOCAL = `http://127.0.0.1:${PORT}`;
const shell = process.platform === 'win32'; // trên Windows, vercel và cloudflared cài qua npm/winget là tệp .cmd
let tunnel = null;
let stopping = false;
const fail = (msg) => {
  stopping = true;
  tunnel?.kill(); // không để lại đường hầm mồ côi khi dừng vì lỗi
  console.error(`\n${msg}`);
  process.exit(1);
};
const healthy = async (base) => {
  try {
    const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(4000) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
};

if (!existsSync(join(WEB, '.vercel', 'project.json'))) fail('Thư mục này chưa nối với dự án Vercel. Chạy `vercel link` một lần rồi chạy lại.');
if (!(await healthy(LOCAL))) fail(`Máy chủ chưa chạy ở ${LOCAL}. Mở một cửa sổ khác, chạy \`npm run host\`, rồi chạy lại lệnh này.`);

// Đường hầm
console.log('Đang mở đường hầm Cloudflare...');
tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', LOCAL], { shell, stdio: ['ignore', 'pipe', 'pipe'] });
tunnel.on('error', () => fail('Không chạy được cloudflared. Cài: macOS `brew install cloudflared`, Windows `winget install Cloudflare.cloudflared`.'));
// Chờ cả địa chỉ lẫn dòng "Registered tunnel connection": gọi thử trước lúc đó thì tên miền mới chưa có, máy sẽ nhớ "không có tên miền này" và lần sau vẫn lỗi.
const tunnelUrl = await new Promise((resolve) => {
  let url = null;
  const seek = (chunk) => {
    const text = String(chunk);
    url ??= /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(text)?.[0] ?? null;
    if (url && /Registered tunnel connection/.test(text)) resolve(url);
  };
  tunnel.stdout.on('data', seek);
  tunnel.stderr.on('data', seek);
  setTimeout(() => resolve(url && 'chưa-kết-nối'), 60_000);
});
if (!tunnelUrl || tunnelUrl === 'chưa-kết-nối') fail('Đường hầm chưa kết nối được tới Cloudflare sau 60 giây. Kiểm tra mạng rồi chạy lại.');
const stop = () => {
  if (stopping) return;
  stopping = true;
  tunnel.kill();
  console.log('\nĐã đóng đường hầm. Trang trên Vercel vẫn mở được nhưng không còn gọi tới máy này cho tới khi chạy lại lệnh.');
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
tunnel.on('exit', () => !stopping && fail('Đường hầm bị đóng. Chạy lại lệnh để mở đường hầm mới.'));

// Tên miền mới cần vài giây để có hiệu lực
let reachable = false;
await new Promise((r) => setTimeout(r, 3000));
for (let i = 0; i < 45 && !reachable; i++) {
  reachable = await healthy(tunnelUrl);
  if (!reachable) await new Promise((r) => setTimeout(r, 2000));
}
if (!reachable) fail(`Mở được đường hầm ${tunnelUrl} nhưng không gọi được máy chủ qua đó.`);
console.log(`Đường hầm: ${tunnelUrl} -> ${LOCAL}`);

// Bản sao để triển khai: không đụng vercel.json của thư mục đang làm việc
const SKIP = new Set(['node_modules', 'dist', '.git', 'server']);
const skip = (rel) => {
  const parts = rel.split(sep);
  const name = parts.at(-1);
  return (
    SKIP.has(parts[0]) ||
    rel.startsWith(join('database', 'data')) ||
    /\.db(-wal|-shm)?$/.test(name) ||
    ((name === '.env' || name.startsWith('.env.')) && name !== '.env.example') ||
    name === '.DS_Store'
  );
};
const dir = mkdtempSync(join(tmpdir(), 'lachtach-vercel-'));
cpSync(WEB, dir, { recursive: true, filter: (src) => src === WEB || !skip(relative(WEB, src)) });
const configFile = join(dir, 'vercel.json');
writeFileSync(configFile, `${JSON.stringify(splitConfig(JSON.parse(readFileSync(configFile, 'utf8')), tunnelUrl), null, 2)}\n`);
writeFileSync(join(dir, '.vercelignore'), splitIgnore(readFileSync(join(dir, '.vercelignore'), 'utf8')));

console.log('Đang triển khai lên Vercel (khoảng một phút)...');
const deployed = await new Promise((resolve) => {
  const vercel = spawn('vercel', ['deploy', '--prod', '--yes'], { cwd: dir, shell, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  vercel.stdout.on('data', (c) => (out += c));
  vercel.stderr.on('data', (c) => (out += c));
  vercel.on('error', () => resolve({ ok: false, out: 'Không chạy được lệnh vercel (cài: npm i -g vercel, rồi vercel login).' }));
  vercel.on('exit', (code) => resolve({ ok: code === 0, out }));
});
rmSync(dir, { recursive: true, force: true });
if (!deployed.ok) {
  tunnel.kill();
  fail(`Triển khai thất bại:\n${deployed.out.slice(-1500)}`);
}
// Địa chỉ ngắn nhất trong kết quả là tên miền chính của dự án (các địa chỉ dài là của từng lần triển khai).
const site = [...new Set(deployed.out.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/g) ?? [])].sort((a, b) => a.length - b.length)[0] ?? '(xem trong Vercel)';

console.log(`\nCửa hàng: ${site}`);
console.log(`Mọi yêu cầu /api, /san-pham, /share, /uploads, sơ đồ trang đi qua ${tunnelUrl} tới máy này.`);
console.log('Giữ cửa sổ này và cửa sổ npm run host mở, máy không ngủ. Ctrl+C để đóng đường hầm.');
