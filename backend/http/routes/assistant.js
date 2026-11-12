// Tuyến trợ lý trò chuyện. Lịch sử chỉ lưu cho khách đã đăng nhập; khách chưa đăng nhập không được lưu gì.
//   POST /api/chat, GET|DELETE /api/chat/history

import { bumpChatStat, chatHistory, clearChat, customerStats, saveChatTurn } from '#database/repositories/index.js';
import { dayKey } from '#shared/commerce/events.js';

import { cutoffIso } from '../../jobs/retention.js';
import { customerFromRequest, requireCustomer } from '../../services/accounts.js';
import { reply as chatReply } from '../../services/chatbot.js';
import { tierFor } from '../../services/pricing.js';
import { HttpError } from '../core.js';
import { clean } from '../validate.js';

export function registerAssistantRoutes({ route, db, now, gemini, keep, storeInfo }) {
  // Trợ lý. Khách đã đăng nhập: lịch sử nằm trong cơ sở dữ liệu theo tài khoản (hạn lưu và số tin tối đa ở backend/jobs/retention.js).
  // Khách chưa đăng nhập: máy chủ không lưu gì; trình duyệt tự giữ vài lượt gần nhất trong bộ nhớ trang và gửi kèm (`context`) để câu hỏi
  // nối tiếp vẫn hiểu được. Chỉ có số đếm ẩn danh (chat_stats) cho cả hai trường hợp.
  const chatSince = () => cutoffIso(now().getTime(), keep.chatRetentionDays);
  const guestContext = (list) =>
    Array.isArray(list)
      ? list
          .slice(-6)
          .filter((m) => m && (m.role === 'user' || m.role === 'bot') && typeof m.text === 'string')
          .map((m) => ({ role: m.role, text: m.text.slice(0, 400) }))
      : [];

  route(
    'POST',
    '/api/chat',
    async ({ req, body }) => {
      const message = clean(body.message, 400);
      if (!message) throw new HttpError(400, 'invalid', 'Tin nhắn trống');
      const account = customerFromRequest(db, req, now().getTime());
      const history = account ? chatHistory(db, account.id, 8, chatSince()) : guestContext(body.context);
      const { aiError: _aiError, ...answer } = await chatReply(
        db,
        {
          message,
          account: account ? { ...account, tier: tierFor(customerStats(db, account.email).spendVnd) } : null,
          history,
          ip: req.socket.remoteAddress ?? 'x',
          store: storeInfo(),
        },
        { gemini },
      );
      bumpChatStat(db, { day: dayKey(now()), intent: answer.intent, source: answer.source, member: Boolean(account) });
      if (account)
        saveChatTurn(db, account.id, { user: message, bot: answer.reply, intent: answer.intent }, { keep: keep.chatKeepPerCustomer, at: now().toISOString() });
      return { ...answer, saved: Boolean(account) };
    },
    { bucket: 'chat', max: 40 },
  );

  route(
    'GET',
    '/api/chat/history',
    ({ req }) => {
      const account = customerFromRequest(db, req, now().getTime());
      return { messages: account ? chatHistory(db, account.id, 20, chatSince()) : [], saved: Boolean(account), retentionDays: keep.chatRetentionDays };
    },
    { bucket: 'chat', max: 40 },
  );

  route('DELETE', '/api/chat/history', ({ req }) => ({ deleted: clearChat(db, requireCustomer(db, req, now().getTime()).id) }), { bucket: 'chat', max: 20 });
}
