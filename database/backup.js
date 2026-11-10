// Sao lưu cơ sở dữ liệu SQLite: VACUUM INTO tạo một bản nhất quán ngay cả khi cửa hàng đang nhận đơn.
// Mỗi ngày một tệp lachtach-YYYY-MM-DD.db trong thư mục sao lưu, giữ `keep` bản mới nhất. Chủ cửa hàng cũng tải được một bản ngay từ
// khu quản trị (GET /api/admin/backup). Nên chép thêm thư mục này ra ngoài máy chủ (xem tai-lieu/VAN-HANH.md).

import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const NAME = /^lachtach-\d{4}-\d{2}-\d{2}\.db$/;

/** Ghi một bản sao nhất quán ra `file` (phải chưa tồn tại). */
export function snapshot(db, file) {
  db.prepare('VACUUM INTO ?').run(file);
  return file;
}

/** Tạo bản sao lưu của ngày `now` nếu chưa có, rồi xóa bản cũ quá số lượng giữ lại. Trả về tên tệp mới tạo hoặc null. */
export function dailyBackup(db, dir, { now = new Date(), keep = 14 } = {}) {
  mkdirSync(dir, { recursive: true });
  const name = `lachtach-${now.toISOString().slice(0, 10)}.db`;
  const file = join(dir, name);
  let created = null;
  if (!existsSync(file)) {
    snapshot(db, file);
    created = name;
  }
  const old = readdirSync(dir)
    .filter((f) => NAME.test(f))
    .sort()
    .slice(0, -keep);
  for (const f of old) rmSync(join(dir, f), { force: true });
  return created;
}
