// Nhật ký thao tác của quản trị viên: ai đổi gì và lúc nào, để chủ cửa hàng truy lại khi có nhầm lẫn.

import { insertAudit, listAudit } from '#database/repositories/index.js';

export const audit = (db, action, target = '', detail = '') =>
  insertAudit(db, {
    at: new Date().toISOString(),
    action: String(action).slice(0, 40),
    target: String(target).slice(0, 80),
    detail: String(detail).slice(0, 300),
  });

export const recentAudit = (db, limit = 100) => listAudit(db, limit);
