// npm run ai:check — thử gọi Gemini một lần bằng khóa trong web/.env (hoặc biến môi trường) và báo kết quả.
// Dùng để biết khóa, tên mô hình và mạng có ổn không trước khi bật trợ lý; không in khóa, không gửi dữ liệu khách.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { geminiFromEnv } from '#backend/services/gemini.js';

import { WEB } from './paths.mjs';

const envFile = join(WEB, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const gemini = geminiFromEnv(process.env, { log: (m) => console.log(`  ${m}`) });
if (!gemini.enabled) {
  console.log('Chưa có GEMINI_API_KEY. Tạo khóa miễn phí ở https://aistudio.google.com/apikey rồi ghi vào web/.env (xem web/.env.example).');
  process.exit(1);
}
console.log(`Đang thử mô hình ${gemini.model} ...`);
const started = Date.now();
try {
  const out = await gemini.generateJson({
    system: 'Chỉ trả JSON.',
    messages: [{ role: 'user', text: 'Trả về đúng JSON {"ok": true, "loi_chao": "một câu chào ngắn bằng tiếng Việt"}' }],
    maxOutputTokens: 100,
    temperature: 0,
  });
  console.log(`OK sau ${Date.now() - started} ms:`, JSON.stringify(out));
} catch (error) {
  console.log(`LỖI (${error.code}${error.status ? `, HTTP ${error.status}` : ''}): ${error.message}`);
  if (error.status === 400 || error.status === 403) console.log('Gợi ý: kiểm tra lại khóa và việc dự án Google của khóa đã bật Gemini API.');
  if (error.status === 404) console.log('Gợi ý: tên mô hình có thể sai hoặc đã đổi; đặt GEMINI_MODEL trong web/.env.');
  process.exit(2);
}
