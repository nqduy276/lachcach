// Kho tin nhắn của trợ lý (chỉ khách đã đăng nhập) và số đếm ẩn danh các câu trả lời.

import { redactContact } from '#shared/text/privacy.js';

import { transaction } from '../connection.js';
import { nowIso } from '../sql.js';

/**
 * Lịch sử trò chuyện: chỉ cho tài khoản đã đăng nhập (khách chưa đăng nhập không được lưu gì). Mỗi lượt (câu hỏi và câu trả lời) ghi
 * trong một giao dịch, rồi cắt bớt tin cũ để mỗi người giữ tối đa `keep` tin: truy vấn cắt chạy trên chỉ mục (customer_id, id).
 * Email và số điện thoại gõ trong câu hỏi bị che trước khi lưu.
 */
export function saveChatTurn(db, customerId, { user, bot, intent = null }, { keep = 50, at = nowIso() } = {}) {
  const hidden = (text) => redactContact(text).slice(0, 1000);
  transaction(db, () => {
    const insert = db.prepare('INSERT INTO chat_messages (customer_id, role, text, intent, created_at) VALUES (?, ?, ?, ?, ?)');
    insert.run(customerId, 'user', hidden(user), null, at);
    insert.run(customerId, 'bot', String(bot ?? '').slice(0, 1000), intent, at);
    db.prepare(
      'DELETE FROM chat_messages WHERE customer_id = ? AND id <= (SELECT id FROM chat_messages WHERE customer_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?)',
    ).run(customerId, customerId, keep);
  });
}
/** Tin mới nhất của một khách (cũ trước). `since` là mốc ISO: tin cũ hơn không trả về, kể cả khi lần dọn kế tiếp chưa chạy. */
export const chatHistory = (db, customerId, limit = 20, since = '') =>
  db
    .prepare('SELECT role, text, intent, created_at AS at FROM chat_messages WHERE customer_id = ? AND created_at >= ? ORDER BY id DESC LIMIT ?')
    .all(customerId, since, limit)
    .reverse();
export const clearChat = (db, customerId) => Number(db.prepare('DELETE FROM chat_messages WHERE customer_id = ?').run(customerId).changes);
/** Đếm một câu trả lời của trợ lý (không lưu nội dung, không danh tính). */
export const bumpChatStat = (db, { day, intent, source, member }) =>
  db
    .prepare(
      'INSERT INTO chat_stats (day, intent, source, member, count) VALUES (?, ?, ?, ?, 1) ON CONFLICT(day, intent, source, member) DO UPDATE SET count = count + 1',
    )
    .run(day, String(intent).slice(0, 30), String(source).slice(0, 12), member ? 1 : 0);
/** Số câu trả lời trong `days` ngày gần nhất theo ý định, nguồn, và khách có đăng nhập hay không. */
export function chatStats(db, { days = 30, today = new Date() } = {}) {
  const from = new Date(today.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const rows = db.prepare('SELECT intent, source, member, SUM(count) AS n FROM chat_stats WHERE day >= ? GROUP BY intent, source, member').all(from);
  const total = rows.reduce((a, r) => a + r.n, 0);
  const by = (pick) => rows.reduce((acc, r) => ({ ...acc, [pick(r)]: (acc[pick(r)] ?? 0) + r.n }), {});
  return {
    days,
    total,
    handoff: by((r) => r.intent).handoff ?? 0,
    byIntent: by((r) => r.intent),
    bySource: by((r) => r.source),
    members: rows.filter((r) => r.member).reduce((a, r) => a + r.n, 0),
  };
}
