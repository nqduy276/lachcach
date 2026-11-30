// Cho trang trên Vercel gọi tới máy chủ chạy trên một máy cụ thể (npm run host đang chạy ở máy đó). Ba cách dùng:
//   npm run host:public                          máy chủ ở máy này: mở đường hầm rồi triển khai lại Vercel
//   npm run host:public -- --tunnel-only         chỉ mở đường hầm, in địa chỉ để gửi cho người giữ dự án Vercel (không cần Vercel)
//   npm run host:public -- --backend <địa chỉ>   chỉ triển khai lại Vercel, trỏ tới máy chủ ở máy khác (địa chỉ đường hầm của máy đó)
// Đường hầm là cloudflared (đường hầm nhanh, không cần tài khoản); địa chỉ đổi mỗi lần mở nên mỗi lần mở lại phải triển khai lại Vercel.
// Ctrl+C đóng đường hầm; khi đó trang trên Vercel vẫn mở được nhưng chạy ở chế độ trình duyệt (không tài khoản, không lưu đơn).
// Triển khai cần Vercel CLI đã đăng nhập và thư mục này đã nối với dự án Vercel (`vercel link`, một lần).

import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

import { WEB } from '../paths.mjs';
import { splitConfig, splitIgnore } from './vercel-split.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const LOCAL = `http://127.0.0.1:${PORT}`;
const shell = process.platform === 'win32'; // trên Windows, vercel và cloudflared cài qua npm/winget là tệp .cmd
const args = process.argv.slice(2);
const tunnelOnly = args.includes('--tunnel-only');
const remote = args.includes('--backend') ? args[args.indexOf('--backend') + 1] : null;

let tunnel = null;
let stopping = false;
const fail = (msg) => {
  stopping = true;
  tunnel?.kill(); // không để lại đường hầm mồ côi khi dừng vì lỗi
  console.error(`\n${msg}`);
  process.exit(1);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const healthy = async (base) => {
  try {
    const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(4000) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
};

/** Mở đường hầm tới máy chủ ở máy này, trả về địa chỉ https khi đã gọi được máy chủ qua đó. */
async function openTunnel() {
  if (!(await healthy(LOCAL))) fail(`Máy chủ chưa chạy ở ${LOCAL}. Mở một cửa sổ khác, chạy \`npm run host\`, rồi chạy lại lệnh này.`);
  console.log('Đang mở đường hầm Cloudflare...');
  tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', LOCAL], { shell, stdio: ['ignore', 'pipe', 'pipe'] });
  tunnel.on('error', () => fail('Không chạy được cloudflared. Cài: macOS `brew install cloudflared`, Windows `winget install --id Cloudflare.cloudflared`.'));
  // Chờ cả địa chỉ lẫn dòng "Registered tunnel connection": gọi thử trước lúc đó thì tên miền mới chưa có, máy sẽ nhớ "không có tên miền này" và lần sau vẫn lỗi.
  const url = await new Promise((resolve) => {
    let found = null;
    const seek = (chunk) => {
      const text = String(chunk);
      found ??= /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(text)?.[0] ?? null;
      if (found && /Registered tunnel connection/.test(text)) resolve(found);
    };
    tunnel.stdout.on('data', seek);
    tunnel.stderr.on('data', seek);
    setTimeout(() => resolve(null), 60_000);
  });
  if (!url) fail('Đường hầm chưa kết nối được tới Cloudflare sau 60 giây. Kiểm tra mạng rồi chạy lại.');
  const stop = () => {
    if (stopping) return;
    stopping = true;
    tunnel.kill();
    console.log('\nĐã đóng đường hầm. Trang trên Vercel vẫn mở được nhưng không còn gọi tới máy này cho tới khi mở lại.');
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  tunnel.on('exit', () => !stopping && fail('Đường hầm bị đóng. Chạy lại lệnh để mở đường hầm mới.'));
  await wait(3000);
  for (let i = 0; i < 45; i++) {
    if (await healthy(url)) return url;
    await wait(2000);
  }
  fail(`Mở được đường hầm ${url} nhưng không gọi được máy chủ qua đó.`);
}

/** Chép mã ra thư mục tạm (không đụng vercel.json đang dùng), trỏ các đường dẫn của máy chủ tới `backend`, rồi triển khai Production. */
async function deploy(backend) {
  if (!existsSync(join(WEB, '.vercel', 'project.json'))) fail('Thư mục này chưa nối với dự án Vercel. Chạy `vercel link` một lần rồi chạy lại.');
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
  writeFileSync(configFile, `${JSON.stringify(splitConfig(JSON.parse(readFileSync(configFile, 'utf8')), backend), null, 2)}\n`);
  writeFileSync(join(dir, '.vercelignore'), splitIgnore(readFileSync(join(dir, '.vercelignore'), 'utf8')));

  console.log('Đang triển khai lên Vercel (khoảng một phút)...');
  const result = await new Promise((resolve) => {
    const vercel = spawn('vercel', ['deploy', '--prod', '--yes'], { cwd: dir, shell, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    vercel.stdout.on('data', (c) => (out += c));
    vercel.stderr.on('data', (c) => (out += c));
    vercel.on('error', () => resolve({ ok: false, out: 'Không chạy được lệnh vercel (cài: npm i -g vercel, rồi vercel login).' }));
    vercel.on('exit', (code) => resolve({ ok: code === 0, out }));
  });
  rmSync(dir, { recursive: true, force: true });
  if (!result.ok) fail(`Triển khai thất bại:\n${result.out.slice(-1500)}`);
  // Địa chỉ ngắn nhất trong kết quả là tên miền chính của dự án (các địa chỉ dài là của từng lần triển khai).
  return [...new Set(result.out.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/g) ?? [])].sort((a, b) => a.length - b.length)[0] ?? '(xem trong Vercel)';
}

if (remote) {
  // Máy chủ ở máy khác: chỉ cần địa chỉ của nó trả lời được.
  let url;
  try {
    url = new URL(remote).origin;
  } catch {
    fail('Dùng: npm run host:public -- --backend https://ten-duong-ham.trycloudflare.com');
  }
  if (!(await healthy(url))) fail(`Không gọi được máy chủ ở ${url}. Kiểm tra máy kia còn chạy npm run host và đường hầm.`);
  const site = await deploy(url);
  console.log(`\nCửa hàng: ${site}\nMọi yêu cầu tới máy chủ đi tới ${url}. Máy kia phải giữ npm run host và đường hầm chạy.`);
} else {
  const url = await openTunnel();
  console.log(`Đường hầm: ${url} -> ${LOCAL}`);
  if (tunnelOnly) {
    console.log(`\nGửi địa chỉ này cho người giữ dự án Vercel. Họ chạy:\n  npm run host:public -- --backend ${url}`);
  } else {
    const site = await deploy(url);
    console.log(`\nCửa hàng: ${site}\nMọi yêu cầu /api, /san-pham, /share, /uploads, sơ đồ trang đi qua ${url} tới máy này.`);
  }
  console.log('Giữ cửa sổ này và cửa sổ npm run host mở, máy không ngủ. Ctrl+C để đóng đường hầm.');
}
