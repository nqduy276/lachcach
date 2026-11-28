// Chạy cửa hàng trên máy này để người ngoài truy cập qua đường hầm (npm run host).
// Máy chủ chỉ nghe ở 127.0.0.1 (đường hầm chạy trên cùng máy), dùng cơ sở dữ liệu riêng ở database/data/host/, trên macOS giữ máy
// không ngủ trong lúc chạy và tự chạy lại nếu tắt đột ngột. Không chạy khi mật khẩu quản trị còn yếu vì trang sẽ công khai trên mạng.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { WEB } from '../paths.mjs';

const envFile = join(WEB, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const password = process.env.ADMIN_PASSWORD ?? '';
if (password.length < 12 || password === 'lachtach-demo') {
  console.error('Chưa chạy: đặt ADMIN_PASSWORD trong tệp .env, dài ít nhất 12 ký tự và khác mật khẩu mặc định, rồi chạy lại.');
  process.exit(1);
}
if (!process.env.PUBLIC_URL) console.warn('Chưa đặt PUBLIC_URL: trang chia sẻ và sơ đồ trang sẽ dùng địa chỉ của đường hầm.');

const env = {
  ...process.env,
  HOST: '127.0.0.1',
  TRUST_PROXY: '1',
  DB_PATH: process.env.DB_PATH || join(WEB, 'database', 'data', 'host', 'lachtach.db'),
};
const server = [process.execPath, '--disable-warning=ExperimentalWarning', join(WEB, 'backend', 'server.js')];
// caffeinate: -i không ngủ khi để yên, -s không ngủ khi đang cắm sạc. Gập máy thì macOS vẫn ngủ.
const [command, ...args] = process.platform === 'darwin' ? ['caffeinate', '-is', ...server] : server;

let quickFailures = 0;
(function run() {
  const startedAt = Date.now();
  spawn(command, args, { env, stdio: 'inherit' }).on('exit', (code, signal) => {
    if (code === 0 || signal === 'SIGINT' || signal === 'SIGTERM') process.exit(0);
    quickFailures = Date.now() - startedAt < 10_000 ? quickFailures + 1 : 0;
    if (quickFailures >= 3) {
      console.error('Máy chủ tắt ngay sau khi chạy 3 lần liên tiếp, xem lỗi ở trên.');
      process.exit(1);
    }
    console.error('Máy chủ tắt đột ngột, chạy lại sau 3 giây.');
    setTimeout(run, 3000);
  });
})();
