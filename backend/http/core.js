// Tiện ích HTTP tối giản cho máy chủ (không dùng thư viện ngoài): trả JSON, đọc thân yêu cầu có giới hạn, giới hạn tần suất,
// tiêu đề bảo mật, và xác thực quản trị bằng mã phiên cấp sau khi nhập đúng mật khẩu.

import { randomBytes, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

/**
 * Chính sách nội dung cho các trang của cửa hàng (chỉ tải từ chính nó). `img.vietqr.io` là nơi vẽ mã VietQR chuyển khoản.
 * Cùng một chuỗi nằm ở frontend/public/_headers cho hosting tĩnh; tests/security.test.js kiểm hai bản khớp nhau.
 */
export const PAGE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://img.vietqr.io; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export function sendJson(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...headers,
  });
  res.end(text);
}

export function sendText(res, status, text, type = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(text), ...SECURITY_HEADERS, ...headers });
  res.end(text);
}

/** Đọc thân JSON, tối đa `limit` byte (mặc định 64 KB): thân quá lớn bị từ chối ngay khi đọc. */
export function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (tooLarge) return; // đã từ chối: đọc bỏ phần còn lại để máy khách nhận được phản hồi 413 thay vì bị ngắt kết nối
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        reject(new HttpError(413, 'too_large', 'Yêu cầu quá lớn'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object');
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'bad_json', 'Nội dung không phải JSON hợp lệ'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Địa chỉ của khách, dùng để giới hạn tần suất. Sau proxy (Vercel, đường hầm) mọi kết nối đều đến từ proxy nên phải đọc tiêu đề.
 * Chỉ bật `trustProxy` khi có proxy phía trước: khách gọi thẳng vào máy chủ có thể tự đặt các tiêu đề này.
 */
export function clientIp(req, trustProxy = false) {
  if (trustProxy)
    for (const name of ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for']) {
      const ip = String(req.headers[name] ?? '')
        .split(',')[0]
        .trim();
      if (ip) return ip;
    }
  return req.socket.remoteAddress ?? 'x';
}

/** Giới hạn tần suất theo địa chỉ và nhóm: tối đa `max` lần trong `windowMs`. */
export function createRateLimiter({ now = () => Date.now() } = {}) {
  const hits = new Map();
  return (key, max, windowMs = 60_000) => {
    const t = now();
    const entry = hits.get(key) ?? { start: t, n: 0 };
    if (t - entry.start >= windowMs) {
      entry.start = t;
      entry.n = 0;
    }
    entry.n += 1;
    hits.set(key, entry);
    if (hits.size > 5000) for (const [k, v] of hits) if (t - v.start >= windowMs) hits.delete(k);
    if (entry.n > max) throw new HttpError(429, 'rate_limited', 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút');
  };
}

/** Quản trị: nhập mật khẩu để nhận mã phiên (hết hạn sau 8 giờ, mất khi máy chủ khởi động lại). */
export function createAdminAuth({ password, now = () => Date.now(), ttlMs = 8 * 3600_000 }) {
  const sessions = new Map();
  const same = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
  };
  return {
    login(given) {
      if (!same(given ?? '', password)) throw new HttpError(401, 'bad_password', 'Mật khẩu không đúng');
      const token = randomBytes(24).toString('hex');
      sessions.set(token, now() + ttlMs);
      return { token, expiresInSeconds: ttlMs / 1000 };
    },
    logout(token) {
      sessions.delete(token);
    },
    require(req) {
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
      const until = token ? sessions.get(token) : undefined;
      if (!until || until < now()) throw new HttpError(401, 'unauthorized', 'Cần đăng nhập quản trị');
      return token;
    },
  };
}
