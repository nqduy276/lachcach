// Khung trò chuyện với trợ lý Lách Tách (máy chủ trả lời bằng luật và dữ liệu cửa hàng, thêm Gemini nếu máy chủ có khóa; xem backend/services/chatbot.js).
// Chỉ hiện khi có máy chủ; hosting tĩnh không có nút này. Là hộp thoại không chặn: bấm Esc hoặc nút đóng để thu lại,
// danh sách tin nhắn là vùng "log" nên trình đọc màn hình đọc câu trả lời mới.
// Lịch sử thuộc về tài khoản: khách đã đăng nhập thấy lại cuộc trò chuyện của mình (ở máy nào cũng vậy, giữ có hạn, xóa được);
// khách chưa đăng nhập không được lưu gì, vài lượt gần nhất chỉ nằm trong bộ nhớ trang để câu hỏi nối tiếp vẫn hiểu. Đổi tài khoản
// (đăng nhập, đăng xuất) thì khung được làm trống để người sau không thấy cuộc trò chuyện của người trước.

import { h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { accountStore } from '../state/account.js';
import { api } from '../state/api.js';
import { icon } from './icons.js';

const WELCOME = (account) =>
  `Chào ${(account && account.fullName.trim().split(/\s+/).at(-1)) || 'bạn'}, mình là trợ lý Lách Tách. Mình gợi ý cà phê và trà theo gu, báo phí giao hàng, mã giảm giá và kiểm tra đơn giúp bạn.`;
const START = ['Gợi ý cà phê đậm', 'Gợi ý trà thanh nhẹ', 'Phí giao hàng', 'Mã giảm giá'];

export async function mountChat(app) {
  if (!(await api.available())) return;

  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Cuộc trò chuyện' });
  const chips = h('div', { class: 'chat-chips' });
  const input = h('input', {
    class: 'chat-input',
    type: 'text',
    name: 'message',
    placeholder: 'Hỏi về cà phê, trà, đơn hàng...',
    autocomplete: 'off',
    maxLength: 300,
    'aria-label': 'Tin nhắn',
  });
  let busy = false;
  let loaded = false;
  let owner = accountStore.get()?.email ?? ''; // chủ của cuộc trò chuyện đang hiện ('' là khách chưa đăng nhập)
  let context = []; // khách chưa đăng nhập: vài lượt gần nhất, chỉ trong bộ nhớ trang

  const bubble = (role, text) => h('div', { class: `chat-msg is-${role}` }, h('p', null, text));

  const addCards = (cards) =>
    cards.length
      ? h(
          'ul',
          { class: 'chat-cards' },
          cards.map((c) =>
            h(
              'li',
              null,
              h(
                'a',
                { href: `#/san-pham/${c.id}`, onClick: hide },
                h('strong', null, c.name),
                c.spec && h('span', { class: 'muted small' }, c.spec),
                h('span', { class: 'num' }, price(c.priceVnd, 'VN')),
                c.reason && h('span', { class: 'small' }, c.reason),
              ),
            ),
          ),
        )
      : null;

  const scroll = () => log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
  const setChips = (list) => chips.replaceChildren(...list.slice(0, 4).map((t) => h('button', { type: 'button', class: 'chip', onClick: () => ask(t) }, t)));

  async function ask(text) {
    const message = text.trim();
    if (!message || busy) return;
    busy = true;
    input.value = '';
    log.append(bubble('user', message));
    const typing = h('div', { class: 'chat-msg is-bot is-typing' }, h('p', null, 'Đang trả lời...'));
    log.append(typing);
    scroll();
    try {
      const answer = await api.chat(message, accountStore.get() ? [] : context.slice(-6));
      typing.remove();
      context = [...context, { role: 'user', text: message }, { role: 'bot', text: answer.reply }].slice(-12);
      const msg = bubble('bot', answer.reply);
      if (answer.source === 'gemini') msg.classList.add('is-ai');
      const cards = addCards(answer.cards ?? []);
      if (cards) msg.append(cards);
      if (answer.handoff) msg.append(h('a', { class: 'btn btn-quiet btn-small', href: '#/lien-he', onClick: hide }, 'Gửi tin nhắn cho nhân viên'));
      log.append(msg);
      setChips(answer.suggestions ?? START);
    } catch (error) {
      typing.remove();
      log.append(
        bubble(
          'bot',
          error.status === 429 ? 'Bạn hỏi nhanh quá, đợi mình vài giây nhé.' : 'Mình đang không kết nối được máy chủ. Bạn thử lại sau ít phút nhé.',
        ),
      );
    } finally {
      busy = false;
      scroll();
    }
  }

  const hide = () => {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  };

  async function open() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    if (!loaded) {
      loaded = true;
      const account = accountStore.get();
      const key = account?.email ?? '';
      let saved = [];
      if (account) {
        try {
          saved = (await api.chatHistory()).messages.slice(-10);
        } catch {
          // không đọc được lịch sử: bắt đầu cuộc mới
        }
      }
      if (key !== owner) return; // đổi tài khoản trong lúc chờ: lượt tải này bỏ đi, lượt của người mới đã chạy trong reset()
      if (saved.length) for (const m of saved) log.append(bubble(m.role, m.text));
      else log.append(bubble('bot', WELCOME(account)));
      setChips(START);
    }
    input.focus();
    scroll();
  }
  /** Làm trống khung khi đổi chủ tài khoản; mở lại thì tải lịch sử của người mới. */
  function reset() {
    log.replaceChildren();
    context = [];
    loaded = false;
    renderNote();
    if (!panel.hidden) open();
  }
  async function clearHistory() {
    try {
      await api.clearChatHistory();
    } catch {
      return;
    }
    log.replaceChildren(bubble('bot', 'Đã xóa lịch sử trò chuyện.'));
    context = [];
    setChips(START);
  }
  function renderNote() {
    const account = accountStore.get();
    const parts = [];
    if (account) parts.push(h('button', { type: 'button', class: 'chat-clear', onClick: clearHistory }, 'Xóa lịch sử'));
    if (api.ai()) parts.push(h('span', null, 'Không nhập thông tin cá nhân.'));
    note.replaceChildren(...parts);
    note.hidden = parts.length === 0;
  }
  function close() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }

  const note = h('p', { class: 'chat-note small muted' });
  const panel = h(
    'section',
    { class: 'chat-panel', id: 'chat-panel', hidden: true, role: 'dialog', 'aria-label': 'Trợ lý Lách Tách' },
    h(
      'header',
      { class: 'chat-head' },
      h('div', null, h('strong', null, 'Trợ lý Lách Tách'), h('p', { class: 'small' }, 'Trả lời tự động từ dữ liệu cửa hàng')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Đóng khung trò chuyện', onClick: close }, icon('close', { size: 18 })),
    ),
    log,
    chips,
    note,
    h(
      'form',
      {
        class: 'chat-form',
        onSubmit: (e) => {
          e.preventDefault();
          ask(input.value);
        },
      },
      input,
      h('button', { type: 'submit', class: 'btn btn-primary', 'aria-label': 'Gửi' }, icon('arrow', { size: 18 })),
    ),
  );
  const toggle = h(
    'button',
    { type: 'button', class: 'chat-toggle', 'aria-expanded': 'false', 'aria-controls': 'chat-panel', onClick: () => (panel.hidden ? open() : close()) },
    icon('chat', { size: 26 }),
    h('span', null, 'Hỏi Lách Tách'),
  );
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  renderNote();
  accountStore.subscribe((account) => {
    const next = account?.email ?? '';
    if (next === owner) return;
    owner = next;
    reset();
  });
  app.append(toggle, panel);
}
