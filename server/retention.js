// Dọn dữ liệu tự động để cơ sở dữ liệu không phình ra, ưu tiên phần trò chuyện của trợ lý.
//
// Chính sách:
//   - Khách chưa đăng nhập: tin nhắn KHÔNG được lưu (chỉ có số đếm ẩn danh trong chat_stats, không có nội dung hay danh tính).
//   - Khách đã đăng nhập: lịch sử gắn với tài khoản, giữ tối đa `chatKeepPerCustomer` tin và tối đa `chatRetentionDays` ngày.
//   - Phiên đăng nhập hết hạn và số đếm trợ lý quá cũ cũng được xóa trong cùng lượt dọn.
//
// Cách làm cho nhanh và không chặn người dùng:
//   - Mỗi điều kiện xóa có chỉ mục riêng (chat_messages.created_at, sessions.expires_at, chat_messages(customer_id, id)), nên xóa theo
//     dải chỉ mục thay vì quét cả bảng.
//   - Xóa theo lô nhỏ (mặc định 500 dòng một câu lệnh, tối đa `maxBatches` lô mỗi lượt) rồi nhường máy chủ cho các yêu cầu khác;
//     còn dư thì hẹn lượt kế tiếp ngay (1 giây), không dồn một giao dịch lớn khóa cơ sở dữ liệu.
//   - Chạy nền theo giờ (không nằm trên đường xử lý yêu cầu). Lúc đọc, truy vấn vẫn lọc theo hạn lưu nên tin quá hạn không hiện ra
//     dù lượt dọn chưa chạy tới.
//   - Số tin tối đa mỗi người được cắt ngay lúc ghi (repo.saveChatTurn): tối đa vài chục bước trên chỉ mục.
//   - Có xóa thì trả bớt trang trống về hệ điều hành (tệp mới tạo có auto_vacuum), rồi PRAGMA optimize để kế hoạch truy vấn không lỗi thời.

export const RETENTION = Object.freeze({ chatRetentionDays: 30, chatKeepPerCustomer: 50, statsDays: 400, batch: 500, maxBatches: 20 });

const DAY = 86_400_000;
export const cutoffIso = (now, days) => new Date(now - days * DAY).toISOString();

/** Đọc cấu hình từ biến môi trường (CHAT_RETENTION_DAYS, CHAT_KEEP_MESSAGES); giá trị không hợp lệ thì dùng mặc định. */
export function retentionFromEnv(env = process.env) {
  const int = (v, fallback, min, max) => (Number.isInteger(Number(v)) && v !== '' && v != null && Number(v) >= min && Number(v) <= max ? Number(v) : fallback);
  return { ...RETENTION, chatRetentionDays: int(env.CHAT_RETENTION_DAYS, RETENTION.chatRetentionDays, 1, 365), chatKeepPerCustomer: int(env.CHAT_KEEP_MESSAGES, RETENTION.chatKeepPerCustomer, 2, 500) };
}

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

/** Xóa tin trò chuyện quá hạn lưu. */
export function purgeChat(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteBatches(db, 'DELETE FROM chat_messages WHERE id IN (SELECT id FROM chat_messages WHERE created_at < ? ORDER BY created_at LIMIT ?)', [cutoffIso(now, o.chatRetentionDays)], o);
}

/** Xóa phiên đăng nhập đã hết hạn. */
export function purgeSessions(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteBatches(db, 'DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE expires_at < ? LIMIT ?)', [new Date(now).toISOString()], o);
}

/** Xóa số đếm trợ lý quá cũ (bảng nhỏ, một câu lệnh theo khóa chính). */
export function purgeChatStats(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return { deleted: Number(db.prepare('DELETE FROM chat_stats WHERE day < ?').run(cutoffIso(now, o.statsDays).slice(0, 10)).changes), more: false };
}

/** Một lượt dọn. `more` là còn dữ liệu quá hạn chưa xóa hết (lượt sau chạy tiếp). */
export function runMaintenance(db, opts = {}) {
  const started = performance.now();
  const chat = purgeChat(db, opts);
  const sessions = purgeSessions(db, opts);
  const stats = purgeChatStats(db, opts);
  const deleted = chat.deleted + sessions.deleted + stats.deleted;
  if (deleted > 0) {
    // Chỉ có tác dụng với tệp tạo có auto_vacuum = INCREMENTAL (tệp mới); với tệp cũ lệnh không làm gì, trang trống vẫn được dùng lại.
    if (db.prepare('PRAGMA auto_vacuum').get().auto_vacuum === 2) db.exec('PRAGMA incremental_vacuum(1000);');
    db.exec('PRAGMA wal_checkpoint(PASSIVE);');
  }
  db.exec('PRAGMA optimize;');
  return { chat: chat.deleted, sessions: sessions.deleted, stats: stats.deleted, deleted, more: chat.more || sessions.more, ms: Math.round((performance.now() - started) * 10) / 10 };
}

/**
 * Hẹn dọn nền: lượt đầu sau 5 giây (xử lý phần tồn từ lúc máy chủ tắt), sau đó mỗi `everyMs`; còn dư thì chạy tiếp sau 1 giây.
 * Bộ hẹn không giữ tiến trình sống (unref).
 */
export function startMaintenance(db, { everyMs = 3_600_000, firstMs = 5_000, log = () => {}, ...opts } = {}) {
  let timer = null;
  let stopped = false;
  const schedule = (ms) => {
    if (stopped) return;
    timer = setTimeout(tick, ms);
    timer.unref?.();
  };
  function tick() {
    let more = false;
    try {
      const r = runMaintenance(db, opts);
      more = r.more;
      if (r.deleted) log(`Dọn dữ liệu: ${r.chat} tin trò chuyện, ${r.sessions} phiên hết hạn, ${r.stats} số đếm cũ (${r.ms} ms)`);
    } catch (error) {
      log(`Dọn dữ liệu lỗi: ${error.message}`);
    }
    schedule(more ? 1000 : everyMs);
  }
  schedule(firstMs);
  return { stop: () => { stopped = true; clearTimeout(timer); }, runNow: () => runMaintenance(db, opts) };
}
