// Đổi cấu hình của thư mục triển khai Vercel: Vercel chỉ phục vụ giao diện, các đường dẫn của máy chủ được chuyển tới máy chủ riêng.
// Dùng: npm run host:vercel -- https://ten-may.ten-mang.ts.net /đường/dẫn/thư-mục-triển-khai
// Sửa vercel.json và thêm `api/` vào .vercelignore trong thư mục đó; muốn quay lại thì khôi phục hai tệp bằng git.

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { WEB } from '../paths.mjs';

export const BACKEND_PATHS = ['/api/:path*', '/share/:path*', '/san-pham/:path*', '/uploads/:path*', '/sitemap.xml', '/robots.txt'];

/** Cấu hình mới: bỏ hàm của Vercel, chuyển các đường dẫn của máy chủ sang `backendUrl`; phần còn lại (dựng, tiêu đề bảo mật) giữ nguyên. */
export function splitConfig(config, backendUrl) {
  const url = new URL(backendUrl);
  if (url.protocol !== 'https:') throw new Error('Địa chỉ máy chủ phải bắt đầu bằng https://');
  const { functions: _functions, ...rest } = config;
  return { ...rest, rewrites: BACKEND_PATHS.map((source) => ({ source, destination: `${url.origin}${source}` })) };
}

/** Thêm `api/` (không dựng hàm Vercel) vào nội dung .vercelignore, giữ nguyên các dòng loại trừ khóa và cơ sở dữ liệu. */
export function splitIgnore(text = '') {
  if (text.split('\n').some((l) => l.trim() === 'api/')) return text;
  return text.trimEnd() ? `${text.trimEnd()}\napi/\n` : 'api/\n';
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [backendUrl, folder] = process.argv.slice(2);
  if (!backendUrl || !folder || resolve(folder) === WEB) {
    console.error('Dùng: npm run host:vercel -- <địa chỉ https của máy chủ> <thư mục triển khai, khác thư mục mã nguồn>');
    process.exit(1);
  }
  const file = join(resolve(folder), 'vercel.json');
  const next = splitConfig(JSON.parse(readFileSync(file, 'utf8')), backendUrl);
  const ignoreFile = join(resolve(folder), '.vercelignore');
  const ignore = existsSync(ignoreFile) ? readFileSync(ignoreFile, 'utf8') : '';
  if (!/^\.env$/m.test(ignore)) {
    console.error(`${ignoreFile} chưa loại trừ .env: chép tệp .vercelignore của mã nguồn sang trước, nếu không khóa sẽ bị tải lên Vercel.`);
    process.exit(1);
  }
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  writeFileSync(ignoreFile, splitIgnore(ignore)); // không dựng hàm Vercel: API do máy chủ riêng trả lời
  console.log(`Đã sửa ${file}: /api và các đường dẫn của máy chủ chuyển tới ${new URL(backendUrl).origin}`);
}
