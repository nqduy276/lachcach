// Khung giải thích: bước đang chọn làm gì, vì sao, và dữ liệu của thông điệp.

import { h } from '../common/dom.js';

function renderValue(value, depth = 0) {
  if (Array.isArray(value)) {
    return h('span', null, '[', ...value.flatMap((v, i) => [i ? ', ' : '', renderValue(v, depth + 1)]), ']');
  }
  if (value && typeof value === 'object') {
    const pad = '  '.repeat(depth + 1);
    const entries = Object.entries(value);
    return h(
      'span',
      null,
      '{\n',
      ...entries.flatMap(([k, v], i) => [pad, h('span', { class: 'j-key' }, k), ': ', renderValue(v, depth + 1), i < entries.length - 1 ? ',\n' : '\n']),
      '  '.repeat(depth),
      '}',
    );
  }
  if (typeof value === 'number') return h('span', { class: 'j-num' }, value);
  if (typeof value === 'boolean') return h('span', { class: 'j-num' }, String(value));
  return h('span', { class: 'j-str' }, `"${value}"`);
}

export function createDetail() {
  const element = h('section', { class: 'detail', 'aria-live': 'polite', 'aria-label': 'Giải thích bước đang chọn' });

  const empty = () =>
    element.replaceChildren(
      h('h3', null, 'Giải thích từng bước'),
      h('p', { class: 'muted' }, 'Khi giao dịch chạy, bước mới nhất sẽ được giải thích ở đây. Bấm vào bất kỳ mũi tên nào để xem lại.'),
    );
  empty();

  return {
    element,
    reset: empty,
    show(step, number, lanes, phaseTitle) {
      const name = (key) => lanes.find((l) => l.key === key)?.name ?? key;
      const route = step.from === step.to ? `${name(step.from)} tự xử lý` : `${name(step.from)} gửi ${name(step.to)}`;
      element.replaceChildren(
        h('p', { class: 'detail-meta' }, `Bước ${number}. ${phaseTitle}`),
        h('h3', null, step.label),
        h('p', { class: 'detail-route' }, route),
        step.why ? h('p', { class: 'detail-why' }, step.why) : h('p', { class: 'muted' }, 'Bước này lặp lại thông điệp ở bước trước để chuyển tiếp kết quả.'),
        Object.keys(step.payload ?? {}).length
          ? h('figure', { class: 'payload' }, h('figcaption', null, 'Dữ liệu minh họa của thông điệp'), h('pre', null, renderValue(step.payload)))
          : null,
      );
    },
  };
}
