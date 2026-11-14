// Vercel Function: chạy máy chủ API của Lách Tách (backend/app.js) trên Vercel, để nút trợ lý, gợi ý, báo giá và đặt hàng hoạt động
// khi triển khai. vercel.json chuyển /api/*, /share/*, /san-pham/*, /uploads/*, /sitemap.xml, /robots.txt về hàm này (đường dẫn gốc được giữ nguyên).
// Chế độ bán thật (STORE_MODE=live) KHÔNG dùng được ở đây: không có nơi lưu bền nên máy chủ từ chối nhận đơn; hãy chạy máy chủ có ổ đĩa (Render, Railway, Fly.io).
//
// Lưu ý quan trọng: Vercel không có ổ đĩa bền, nên cơ sở dữ liệu ở đây nằm trong bộ nhớ của từng phiên bản hàm và được nạp lại từ
// danh mục gốc mỗi lần hàm khởi động. Trợ lý, gợi ý, báo giá, trang chia sẻ chạy bình thường; còn tài khoản, đơn hàng và lịch sử trò
// chuyện KHÔNG được giữ lâu (mất khi hàm bị thu hồi hoặc khi yêu cầu rơi vào phiên bản khác). Muốn lưu bền thì chạy máy chủ ở nơi có
// ổ đĩa (Render, Railway, Fly.io; xem README) rồi cho vercel.json chuyển /api/* tới đó.
//
// Biến môi trường (đặt trong Project Settings > Environment Variables, rồi Redeploy):
//   GEMINI_API_KEY   khóa Gemini cho trợ lý và gợi ý bằng lời; trống thì trợ lý trả lời bằng luật
//   ADMIN_PASSWORD   mật khẩu quản trị; không đặt thì khu quản trị bị khóa (mật khẩu ngẫu nhiên mỗi lần khởi động)
//   PUBLIC_URL       địa chỉ công khai (tùy chọn)
//   GEMINI_MODEL, GEMINI_DAILY_LIMIT, CHAT_RETENTION_DAYS, CHAT_KEEP_MESSAGES   tùy chọn

import { randomBytes } from 'node:crypto';

import { createApp } from '#backend/app.js';
import { loadConfig } from '#backend/config.js';
import { retentionFromEnv } from '#backend/jobs/retention.js';
import { geminiFromEnv } from '#backend/services/gemini.js';
import { openDb } from '#database/connection.js';

let app = null;
function getApp() {
  if (!app) {
    let adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      adminPassword = randomBytes(24).toString('hex');
      console.warn('ADMIN_PASSWORD chưa đặt: khu quản trị bị khóa. Đặt biến này trong Vercel để đăng nhập quản trị.');
    }
    app = createApp({
      db: openDb(':memory:'),
      adminPassword,
      publicUrl: process.env.PUBLIC_URL ?? '',
      gemini: geminiFromEnv(),
      chat: retentionFromEnv(),
      config: loadConfig(),
      persistent: false,
    });
  }
  return app;
}

export default function handler(req, res) {
  // Sau proxy của Vercel, địa chỉ của kết nối luôn là của proxy; lấy địa chỉ khách thật để giới hạn tần suất theo từng người.
  const ip =
    String(req.headers['x-forwarded-for'] ?? '')
      .split(',')[0]
      .trim() || String(req.headers['x-real-ip'] ?? '');
  if (ip) {
    try {
      Object.defineProperty(req.socket, 'remoteAddress', { value: ip, configurable: true });
    } catch {
      // không đặt được thì dùng địa chỉ của kết nối
    }
  }
  return getApp().handle(req, res);
}
