// Phục vụ giao diện đã dựng (thư mục dist/) cùng cổng với API, kèm tiêu đề bảo mật và bộ nhớ đệm dài cho tệp băm tên.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

import { PAGE_CSP, SECURITY_HEADERS } from './core.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mmd': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

/** Trả về hàm `serve(res, pathname, { https })`: gửi tệp nếu có và trả true; không có `publicDir` hoặc không thấy tệp thì trả false. */
export function createStaticServer(publicDir) {
  return function serve(res, pathname, { https = false } = {}) {
    if (!publicDir) return false;
    const root = resolve(publicDir);
    const rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '') || 'index.html';
    const file = join(root, rel);
    if (file !== root && !file.startsWith(root + sep)) return false;
    const target = existsSync(file) && statSync(file).isDirectory() ? join(file, 'index.html') : file;
    if (!existsSync(target) || !statSync(target).isFile()) return false;
    const cache = rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    const html = extname(target) === '.html';
    res.writeHead(200, {
      'Content-Type': MIME[extname(target)] ?? 'application/octet-stream',
      'Cache-Control': cache,
      ...SECURITY_HEADERS,
      ...(html ? { 'Content-Security-Policy': PAGE_CSP, 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()' } : {}),
      ...(https ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
    });
    createReadStream(target).pipe(res);
    return true;
  };
}
