// Ứng dụng Lách Tách: lắp bộ định tuyến, các nhóm tuyến, giới hạn tần suất, xác thực quản trị và phục vụ giao diện đã dựng (dist/).
// `createApp` không tự mở cổng: trả về `handle(req, res)` để chạy bằng `node:http` (server.js), bằng Vercel Function (api/index.js) hoặc trong kiểm thử.
//
// Các nhóm tuyến nằm ở http/routes/:
//   system     GET /api/health, /api/store
//   auth       tài khoản khách                       catalog    sản phẩm, đếm hành vi, gợi ý
//   orders     báo giá, đặt hàng, tra và hủy đơn      assistant  trợ lý trò chuyện
//   social     chia sẻ, danh mục Facebook/TikTok      shop       đánh giá, liên hệ, ảnh tải lên, SEO
//   admin      quản trị cốt lõi                       admin-ops  cài đặt, tin nhắn, đánh giá, nhật ký, sao lưu
// Danh sách đầy đủ kèm mô tả: api/README.md.

import { createServer } from 'node:http';

import { openDb } from '#database/connection.js';
import { seedProducts } from '#database/repositories/index.js';
import { PRODUCTS } from '#shared/data/catalog.js';

import { loadConfig } from './config.js';
import { clientIp, createAdminAuth, createRateLimiter, HttpError, readJson, sendJson, sendText } from './http/core.js';
import { createRouter } from './http/router.js';
import { registerAdminOpsRoutes } from './http/routes/admin-ops.js';
import { registerAdminRoutes } from './http/routes/admin.js';
import { registerAssistantRoutes } from './http/routes/assistant.js';
import { registerAuthRoutes } from './http/routes/auth.js';
import { registerCatalogRoutes } from './http/routes/catalog.js';
import { registerOrderRoutes } from './http/routes/orders.js';
import { registerShopRoutes } from './http/routes/shop.js';
import { registerSocialRoutes } from './http/routes/social.js';
import { registerSystemRoutes } from './http/routes/system.js';
import { createStaticServer } from './http/static.js';
import { RETENTION } from './jobs/retention.js';
import { createNotifier } from './services/notify.js';
import { publicStore, readSettings } from './services/settings.js';

export function createApp({
  db = openDb(':memory:'),
  adminPassword = 'lachtach-demo',
  publicDir = null,
  publicUrl = '',
  gemini = null,
  now = () => new Date(),
  chat = {},
  config = loadConfig(),
  persistent = true,
  trustProxy = false,
  requestLog = null,
  fetchFn,
} = {}) {
  seedProducts(db, PRODUCTS);

  const router = createRouter();
  const limit = createRateLimiter();
  const auth = createAdminAuth({ password: adminPassword });
  const serveStatic = createStaticServer(publicDir);
  const notify = createNotifier({ url: config.webhookUrl, fetchFn });
  const keep = { ...RETENTION, ...chat }; // hạn lưu và số tin tối đa của lịch sử trò chuyện (jobs/retention.js)
  const storeInfo = () => publicStore({ config, settings: readSettings(db), persistent });
  const originOf = (req) => {
    if (publicUrl) return publicUrl.replace(/\/$/, '');
    // Sau proxy (Vercel chuyển tiếp qua đường hầm), Host là địa chỉ đường hầm; địa chỉ khách thấy nằm ở x-forwarded-host.
    const forwarded = trustProxy ? String(req.headers['x-forwarded-host'] ?? '').split(',')[0] : '';
    const host = String(forwarded || req.headers.host || 'localhost').replace(/[^A-Za-z0-9.:-]/g, '');
    return `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`;
  };

  const ctx = { route: router.route, db, now, config, persistent, gemini, keep, limit, auth, notify, storeInfo, originOf };
  registerSystemRoutes(ctx);
  registerAuthRoutes(ctx);
  registerCatalogRoutes(ctx);
  registerOrderRoutes(ctx);
  registerAssistantRoutes(ctx);
  registerSocialRoutes(ctx);
  registerShopRoutes(ctx);
  registerAdminRoutes(ctx);
  registerAdminOpsRoutes(ctx);

  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      req.clientIp = clientIp(req, trustProxy);
      if (requestLog) {
        // Một dòng mỗi yêu cầu: giờ, phương thức, đường dẫn (bỏ phần sau dấu ?, nơi có thể có email), mã trả về, thời gian.
        const started = performance.now();
        res.once('finish', () =>
          requestLog(`${new Date().toTimeString().slice(0, 8)} ${req.method} ${url.pathname} ${res.statusCode} ${Math.round(performance.now() - started)}ms`),
        );
      }
      limit(`${req.clientIp}:all`, 600);
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const found = router.match(method, url.pathname);
      if (!found) {
        if (method === 'GET' && !url.pathname.startsWith('/api/') && serveStatic(res, url.pathname, { https: req.headers['x-forwarded-proto'] === 'https' }))
          return;
        if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'not_found', 'Không có đường dẫn này');
        sendText(res, 404, 'Không tìm thấy');
        return;
      }
      const { route, params } = found;
      if (route.bucket) limit(`${req.clientIp}:${route.bucket}`, route.max ?? 60);
      if (route.admin) auth.require(req);
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? await readJson(req, route.bodyLimit) : {};
      const result = await route.handler({ req, res, url, params, body });
      if (result === null) return; // handler đã tự trả lời
      const wrapped = result?.status && result?.body;
      sendJson(res, wrapped ? result.status : 200, wrapped ? result.body : result);
    } catch (error) {
      if (res.headersSent) return;
      if (error instanceof HttpError) sendJson(res, error.status, { error: { code: error.code, message: error.message } });
      else {
        console.error(error);
        sendJson(res, 500, { error: { code: 'internal', message: 'Lỗi máy chủ' } });
      }
    }
  }

  return { handle, db, routes: router.list, server: () => createServer(handle) };
}
