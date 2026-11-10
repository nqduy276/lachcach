// Các tuyến của khu quản trị cho cửa hàng thật: cài đặt cửa hàng, tin nhắn liên hệ, đánh giá, ảnh sản phẩm, nhật ký và bản sao lưu.
// Mọi tuyến đều yêu cầu đăng nhập quản trị (tùy chọn `admin: true`).

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { snapshot } from '#database/backup.js';
import { listContactMessages, markContactHandled } from '#database/repositories/index.js';

import { audit, recentAudit } from '../../services/audit.js';
import { deleteReview, listAllReviews } from '../../services/reviews.js';
import { BANKS, publicStore, readSettings, setupIssues, writeSettings } from '../../services/settings.js';
import { saveUpload } from '../../services/uploads.js';
import { HttpError } from '../core.js';

export function registerAdminOpsRoutes({ route, db, now, config, persistent }) {
  const settingsView = () => {
    const settings = readSettings(db);
    return { settings, banks: BANKS, issues: setupIssues(settings), store: publicStore({ config, settings, persistent }) };
  };

  route('GET', '/api/admin/settings', () => settingsView(), { admin: true });
  route(
    'PUT',
    '/api/admin/settings',
    ({ body }) => {
      writeSettings(db, body);
      audit(db, 'settings.update', '', Object.keys(body ?? {}).join(', '));
      return settingsView();
    },
    { admin: true },
  );

  route('GET', '/api/admin/messages', () => ({ messages: listContactMessages(db) }), { admin: true });
  route(
    'PATCH',
    '/api/admin/messages/:id',
    ({ params, body }) => {
      if (!markContactHandled(db, Number(params.id), body.handled)) throw new HttpError(404, 'not_found', 'Không có tin nhắn này');
      return { ok: true };
    },
    { admin: true },
  );

  route('GET', '/api/admin/reviews', () => ({ reviews: listAllReviews(db) }), { admin: true });
  route(
    'DELETE',
    '/api/admin/reviews/:id',
    ({ params }) => {
      if (!deleteReview(db, Number(params.id))) throw new HttpError(404, 'not_found', 'Không có đánh giá này');
      audit(db, 'review.delete', params.id);
      return { ok: true };
    },
    { admin: true },
  );

  route('POST', '/api/admin/uploads', ({ body }) => ({ status: 201, body: saveUpload(db, body.dataUrl) }), { admin: true, bodyLimit: 5 * 1024 * 1024 });

  route('GET', '/api/admin/audit', () => ({ log: recentAudit(db, 100) }), { admin: true });

  // Tải một bản sao cơ sở dữ liệu (toàn bộ đơn, khách, sản phẩm, ảnh) để cất giữ ngoài máy chủ.
  route(
    'GET',
    '/api/admin/backup',
    ({ res }) => {
      if (!persistent) throw new HttpError(409, 'not_persistent', 'Cơ sở dữ liệu đang nằm trong bộ nhớ, không có gì để sao lưu');
      const dir = mkdtempSync(join(tmpdir(), 'lachtach-backup-'));
      try {
        const file = snapshot(db, join(dir, 'lachtach.db'));
        const data = readFileSync(file);
        audit(db, 'backup.download');
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': data.length,
          'Content-Disposition': `attachment; filename="lachtach-${now().toISOString().slice(0, 10)}.db"`,
          'Cache-Control': 'no-store',
        });
        res.end(data);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
      return null;
    },
    { admin: true },
  );
}
