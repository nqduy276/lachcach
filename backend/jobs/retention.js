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
//   - Số tin tối đa mỗi người được cắt ngay lúc ghi (database/repositories/chat.js): tối đa vài chục bước trên chỉ mục.
//   - Có xóa thì trả bớt trang trống về hệ điều hành (tệp mới tạo có auto_vacuum), rồi PRAGMA optimize để kế hoạch truy vấn không lỗi thời.

import { dailyBackup } from '#database/backup.js';
import { compact, deleteAuditBefore, deleteChatBefore, deleteChatStatsBefore, deleteSessionsBefore, optimize } from '#database/maintenance.js';

import { expireUnpaidOrders } from '../services/orders.js';

export const RETENTION = Object.freeze({ chatRetentionDays: 30, chatKeepPerCustomer: 50, statsDays: 400, auditDays: 365, batch: 500, maxBatches: 20 });

const DAY = 86_400_000;
export const cutoffIso = (now, days) => new Date(now - days * DAY).toISOString();

/** Đọc cấu hình từ biến môi trường (CHAT_RETENTION_DAYS, CHAT_KEEP_MESSAGES); giá trị không hợp lệ thì dùng mặc định. */
export function retentionFromEnv(env = process.env) {
  const int = (v, fallback, min, max) => (Number.isInteger(Number(v)) && v !== '' && v != null && Number(v) >= min && Number(v) <= max ? Number(v) : fallback);
  return {
    ...RETENTION,
    chatRetentionDays: int(env.CHAT_RETENTION_DAYS, RETENTION.chatRetentionDays, 1, 365),
    chatKeepPerCustomer: int(env.CHAT_KEEP_MESSAGES, RETENTION.chatKeepPerCustomer, 2, 500),
  };
}

/** Xóa tin trò chuyện quá hạn lưu. */
export function purgeChat(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteChatBefore(db, cutoffIso(now, o.chatRetentionDays), o);
}

/** Xóa phiên đăng nhập đã hết hạn. */
export function purgeSessions(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteSessionsBefore(db, new Date(now).toISOString(), o);
}

/** Xóa số đếm trợ lý quá cũ. */
export function purgeChatStats(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteChatStatsBefore(db, cutoffIso(now, o.statsDays).slice(0, 10));
}

/** Xóa dòng nhật ký quản trị quá cũ. */
export function purgeAudit(db, { now = Date.now(), ...opts } = {}) {
  const o = { ...RETENTION, ...opts };
  return deleteAuditBefore(db, cutoffIso(now, o.auditDays));
}

/**
 * Một lượt dọn. `more` là còn dữ liệu quá hạn chưa xóa hết (lượt sau chạy tiếp).
 * Có `expireHours` thì hủy luôn các đơn chuyển khoản quá hạn chưa thấy tiền; có `backupDir` thì tạo bản sao lưu của ngày nếu chưa có.
 */
export function runMaintenance(db, opts = {}) {
  const started = performance.now();
  const chat = purgeChat(db, opts);
  const sessions = purgeSessions(db, opts);
  const stats = purgeChatStats(db, opts);
  const audit = purgeAudit(db, opts);
  const deleted = chat.deleted + sessions.deleted + stats.deleted + audit.deleted;
  const expired = opts.expireHours ? expireUnpaidOrders(db, { now: opts.now, hours: opts.expireHours }) : 0;
  const backup = opts.backupDir ? dailyBackup(db, opts.backupDir, { now: new Date(opts.now ?? Date.now()), keep: opts.backupKeep }) : null;
  if (deleted > 0) compact(db);
  optimize(db);
  return {
    chat: chat.deleted,
    sessions: sessions.deleted,
    stats: stats.deleted,
    deleted,
    expired,
    backup,
    more: chat.more || sessions.more,
    ms: Math.round((performance.now() - started) * 10) / 10,
  };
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
      if (r.expired) log(`Đã hủy ${r.expired} đơn chuyển khoản quá hạn chưa nhận được tiền`);
      if (r.backup) log(`Đã sao lưu cơ sở dữ liệu: ${r.backup}`);
    } catch (error) {
      log(`Dọn dữ liệu lỗi: ${error.message}`);
    }
    schedule(more ? 1000 : everyMs);
  }
  schedule(firstMs);
  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
    runNow: () => runMaintenance(db, opts),
  };
}
