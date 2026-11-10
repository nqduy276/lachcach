// Kết nối SQLite của Lách Tách, dùng mô-đun có sẵn `node:sqlite` của Node (không cần thư viện ngoài).
// Số thẻ KHÔNG BAO GIỜ được lưu: đơn chỉ có phương thức, trạng thái và bốn số cuối. Lược đồ ở schema.js, nâng cấp ở migrations.js.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { dropLegacyChat, migrate } from './migrations.js';
import { SCHEMA } from './schema.js';

/** Mở (hoặc tạo) cơ sở dữ liệu. `path` là ':memory:' trong kiểm thử. */
export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  // Tệp mới: cho phép trả trang trống về hệ điều hành sau khi xóa nhiều dòng (PRAGMA incremental_vacuum). Chỉ đặt được trước khi tạo bảng.
  if (path !== ':memory:' && db.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n === 0) db.exec('PRAGMA auto_vacuum = INCREMENTAL;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  dropLegacyChat(db);
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Chạy `fn` trong một giao dịch: lỗi thì hoàn tác toàn bộ. */
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
