// Tuyến hệ thống: kiểm tra sức khỏe (giao diện dò tại đây để biết máy chủ có chạy không) và thông tin công khai của cửa hàng.
//   GET /api/health, GET /api/store

import { listProducts } from '#database/repositories/index.js';

export function registerSystemRoutes({ route, db, now, config, gemini, keep, storeInfo }) {
  route('GET', '/api/health', () => ({
    ok: true,
    database: 'sqlite',
    products: listProducts(db).length,
    accounts: true,
    ai: { enabled: Boolean(gemini?.enabled), model: gemini?.enabled ? gemini.model : null },
    chat: { retentionDays: keep.chatRetentionDays },
    mode: config.mode,
    time: now().toISOString(),
  }));
  route('GET', '/api/store', () => storeInfo());
}
