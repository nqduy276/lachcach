// Khởi động máy chủ: node backend/server.js (hoặc npm run api)
//   PORT              cổng (mặc định 8787)
//   HOST              địa chỉ nghe (mặc định mọi địa chỉ; đặt 127.0.0.1 khi chỉ cho đường hầm trên cùng máy gọi vào)
//   TRUST_PROXY       đặt 1 khi đứng sau proxy hoặc đường hầm, để giới hạn tần suất theo địa chỉ khách thật
//   LOG_REQUESTS      đặt 1 để in một dòng cho mỗi yêu cầu (npm run dev và npm run host tự bật)
//   DB_PATH           tệp SQLite (mặc định database/data/lachtach.db)
//   ADMIN_PASSWORD    mật khẩu quản trị (mặc định "lachtach-demo", CHỈ dùng khi chạy thử)
//   PUBLIC_URL        địa chỉ công khai, dùng trong trang chia sẻ và danh mục (mặc định lấy từ tiêu đề Host)
//   GEMINI_API_KEY    khóa Gemini cho trợ lý và gợi ý bằng lời (xem backend/services/gemini.js); không có thì dùng luật
//   GEMINI_MODEL, GEMINI_DAILY_LIMIT, GEMINI_TIMEOUT_MS, GEMINI_ENDPOINT   tùy chọn
//   CHAT_RETENTION_DAYS   số ngày giữ lịch sử trò chuyện của khách đã đăng nhập (mặc định 30); khách chưa đăng nhập không được lưu
//   CHAT_KEEP_MESSAGES    số tin tối đa mỗi người (mặc định 50)
//   STORE_MODE            demo (mặc định, thanh toán mô phỏng) hoặc live (bán thật; bắt buộc ADMIN_PASSWORD dài từ 12 ký tự)
//   ORDER_EXPIRE_HOURS, ORDER_WEBHOOK_URL, BACKUP_KEEP   xem backend/config.js
//   Các biến trên có thể đặt trong tệp .env ở thư mục gốc của dự án (không đưa vào git; mẫu ở .env.example).
//   Nếu thư mục dist/ đã được dựng (npm run build), máy chủ phục vụ luôn giao diện ở cùng cổng.

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { openDb } from '#database/connection.js';

import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { retentionFromEnv, startMaintenance } from './jobs/retention.js';
import { geminiFromEnv } from './services/gemini.js';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile); // biến đã đặt ngoài môi trường được ưu tiên hơn tệp

const port = Number(process.env.PORT ?? 8787);
const dbPath = process.env.DB_PATH ?? join(here, '..', 'database', 'data', 'lachtach.db');
const dist = join(here, '..', 'dist');

const config = loadConfig();
// Bán thật thì bắt buộc có mật khẩu quản trị riêng đủ dài: không bao giờ chạy với mật khẩu mặc định khi đang nhận đơn của khách.
if (config.live && (process.env.ADMIN_PASSWORD ?? '').length < config.adminMinLength) {
  console.error(`STORE_MODE=live cần ADMIN_PASSWORD dài ít nhất ${config.adminMinLength} ký tự. Đặt biến này rồi chạy lại.`);
  process.exit(1);
}
const adminPassword = process.env.ADMIN_PASSWORD ?? 'lachtach-demo';
if (!process.env.ADMIN_PASSWORD) console.warn('Cảnh báo: đang dùng mật khẩu quản trị mặc định. Đặt ADMIN_PASSWORD trước khi đưa lên mạng.');

const gemini = geminiFromEnv();
const db = openDb(dbPath);
const retention = retentionFromEnv();
const app = createApp({
  db,
  adminPassword,
  publicDir: existsSync(dist) ? dist : null,
  publicUrl: process.env.PUBLIC_URL ?? '',
  gemini,
  chat: retention,
  config,
  persistent: true,
  trustProxy: process.env.TRUST_PROXY === '1',
  requestLog: process.env.LOG_REQUESTS === '1' ? (line) => console.log(line) : null,
});
// Chạy nền theo giờ: dọn dữ liệu quá hạn, hủy đơn chuyển khoản quá hạn (bán thật), sao lưu mỗi ngày một bản cạnh tệp cơ sở dữ liệu.
startMaintenance(db, {
  ...retention,
  expireHours: config.live ? config.expireHours : 0,
  backupDir: join(dirname(dbPath), 'sao-luu'),
  backupKeep: config.backupKeep,
  log: (line) => console.log(line),
});
app.server().listen(port, process.env.HOST || undefined, () => {
  console.log(`Máy chủ Lách Tách: http://localhost:${port}  (cơ sở dữ liệu ${dbPath})`);
  console.log(
    config.live
      ? 'Chế độ: BÁN THẬT (thanh toán khi nhận hàng, chuyển khoản; chủ cửa hàng xác nhận tiền ở khu quản trị)'
      : 'Chế độ: TRÌNH DIỄN (thanh toán mô phỏng). Đặt STORE_MODE=live để bán thật.',
  );
  console.log(
    gemini.enabled
      ? `Trợ lý AI: bật (Gemini, mô hình ${gemini.model})`
      : 'Trợ lý AI: tắt (đặt GEMINI_API_KEY trong tệp .env để bật; trợ lý vẫn trả lời bằng luật)',
  );
  console.log(
    `Trò chuyện: chỉ lưu cho khách đã đăng nhập, giữ ${retention.chatRetentionDays} ngày và tối đa ${retention.chatKeepPerCustomer} tin mỗi người; khách chưa đăng nhập không lưu`,
  );
  if (existsSync(dist)) console.log('Đang phục vụ giao diện từ dist/');
});
