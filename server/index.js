// Khởi động máy chủ: node server/index.js
//   PORT              cổng (mặc định 8787)
//   DB_PATH           tệp SQLite (mặc định server/data/lachtach.db)
//   ADMIN_PASSWORD    mật khẩu quản trị (mặc định "lachtach-demo", CHỈ dùng khi chạy thử)
//   PUBLIC_URL        địa chỉ công khai, dùng trong trang chia sẻ và danh mục (mặc định lấy từ tiêu đề Host)
//   GEMINI_API_KEY    khóa Gemini cho trợ lý và gợi ý bằng lời (xem server/services/gemini.js); không có thì dùng luật
//   GEMINI_MODEL, GEMINI_DAILY_LIMIT, GEMINI_TIMEOUT_MS, GEMINI_ENDPOINT   tùy chọn
//   CHAT_RETENTION_DAYS   số ngày giữ lịch sử trò chuyện của khách đã đăng nhập (mặc định 30); khách chưa đăng nhập không được lưu
//   CHAT_KEEP_MESSAGES    số tin tối đa mỗi người (mặc định 50)
//   Các biến trên có thể đặt trong tệp web/.env (không đưa vào git; mẫu ở web/.env.example).
//   Nếu thư mục dist/ đã được dựng (npm run build), máy chủ phục vụ luôn giao diện ở cùng cổng.

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openDb } from './db.js';
import { retentionFromEnv, startMaintenance } from './retention.js';
import { geminiFromEnv } from './services/gemini.js';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile); // biến đã đặt ngoài môi trường được ưu tiên hơn tệp

const port = Number(process.env.PORT ?? 8787);
const dbPath = process.env.DB_PATH ?? join(here, 'data', 'lachtach.db');
const dist = join(here, '..', 'dist');

const adminPassword = process.env.ADMIN_PASSWORD ?? 'lachtach-demo';
if (!process.env.ADMIN_PASSWORD) console.warn('Cảnh báo: đang dùng mật khẩu quản trị mặc định. Đặt ADMIN_PASSWORD trước khi đưa lên mạng.');

const gemini = geminiFromEnv();
const db = openDb(dbPath);
const retention = retentionFromEnv();
const app = createApp({ db, adminPassword, publicDir: existsSync(dist) ? dist : null, publicUrl: process.env.PUBLIC_URL ?? '', gemini, chat: retention });
startMaintenance(db, { ...retention, log: (line) => console.log(line) }); // dọn tin trò chuyện quá hạn, phiên hết hạn: chạy nền theo giờ
app.server().listen(port, () => {
  console.log(`Máy chủ Lách Tách: http://localhost:${port}  (cơ sở dữ liệu ${dbPath})`);
  console.log(gemini.enabled ? `Trợ lý AI: bật (Gemini, mô hình ${gemini.model})` : 'Trợ lý AI: tắt (đặt GEMINI_API_KEY trong web/.env để bật; trợ lý vẫn trả lời bằng luật)');
  console.log(`Trò chuyện: chỉ lưu cho khách đã đăng nhập, giữ ${retention.chatRetentionDays} ngày và tối đa ${retention.chatKeepPerCustomer} tin mỗi người; khách chưa đăng nhập không lưu`);
  if (existsSync(dist)) console.log('Đang phục vụ giao diện từ dist/');
});
