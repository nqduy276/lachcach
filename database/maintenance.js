// Dọn dữ liệu ở tầng cơ sở dữ liệu: xóa theo lô nhỏ và thu gọn tệp. Chính sách (giữ bao lâu, khi nào chạy) nằm ở backend/jobs/retention.js.

/** Xóa theo lô: `sql` có đúng một dấu ? cuối cùng cho cỡ lô. Trả về tổng dòng đã xóa và còn lô nào chưa chạy hay không. */
function deleteBatches(db, sql, params, { batch, maxBatches }) {
  const stmt = db.prepare(sql);
  let total = 0;
  for (let i = 0; i < maxBatches; i++) {
    const changed = Number(stmt.run(...params, batch).changes);
    total += changed;
    if (changed < batch) return { deleted: total, more: false };
  }
  return { deleted: total, more: true };
}

/** Xóa tin trò chuyện tạo trước `iso`. */
export const deleteChatBefore = (db, iso, limits) =>
  deleteBatches(db, 'DELETE FROM chat_messages WHERE id IN (SELECT id FROM chat_messages WHERE created_at < ? ORDER BY created_at LIMIT ?)', [iso], limits);

/** Xóa phiên đăng nhập hết hạn trước `iso`. */
export const deleteSessionsBefore = (db, iso, limits) =>
  deleteBatches(db, 'DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE expires_at < ? LIMIT ?)', [iso], limits);

/** Xóa số đếm trợ lý của các ngày trước `day` (YYYY-MM-DD). Bảng nhỏ: một câu lệnh theo khóa chính. */
export const deleteChatStatsBefore = (db, day) => ({ deleted: Number(db.prepare('DELETE FROM chat_stats WHERE day < ?').run(day).changes), more: false });

/** Xóa dòng nhật ký quản trị tạo trước `iso`. */
export const deleteAuditBefore = (db, iso) => ({ deleted: Number(db.prepare('DELETE FROM audit_log WHERE at < ?').run(iso).changes), more: false });

/** Sau khi xóa nhiều dòng: trả trang trống về hệ điều hành và chốt nhật ký ghi trước (WAL). */
export function compact(db) {
  // Chỉ có tác dụng với tệp tạo có auto_vacuum = INCREMENTAL (tệp mới); với tệp cũ lệnh không làm gì, trang trống vẫn được dùng lại.
  if (db.prepare('PRAGMA auto_vacuum').get().auto_vacuum === 2) db.exec('PRAGMA incremental_vacuum(1000);');
  db.exec('PRAGMA wal_checkpoint(PASSIVE);');
}

/** Cập nhật thống kê để kế hoạch truy vấn không lỗi thời. */
export const optimize = (db) => db.exec('PRAGMA optimize;');
