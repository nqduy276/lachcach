// Thanh trạng thái giao dịch: năm chặng của đường thành công, đổi sang nhãn đỏ khi thất bại hoặc hủy.

import { HAPPY_PATH, STATE_HINTS, STATE_LABELS } from '../domain/payment.js';
import { fill, h } from '../shared/dom.js';

export function createStateBar() {
  const list = h('ol', { class: 'state-list' });
  const hint = h('p', { class: 'state-hint', 'aria-live': 'polite' });
  const element = h('div', { class: 'state-bar' }, list, hint);

  function render(state, visited) {
    const failed = state === 'FAILED' || state === 'CANCELLED';
    const reached = new Set(visited);
    fill(
      list,
      ...HAPPY_PATH.map((s) => {
        const done = reached.has(s) && s !== state;
        const current = s === state;
        return h(
          'li',
          { class: `state${done ? ' is-done' : ''}${current ? ' is-current' : ''}`, 'aria-current': current ? 'step' : null },
          STATE_LABELS[s],
        );
      }),
      failed && h('li', { class: 'state is-current is-failed', 'aria-current': 'step' }, STATE_LABELS[state]),
    );
    hint.textContent = STATE_HINTS[state] ?? 'Chưa có giao dịch. Bấm Thanh toán để bắt đầu.';
  }

  render('INIT', []);
  return { element, render };
}
