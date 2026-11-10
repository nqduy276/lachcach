// Sơ đồ tuần tự vẽ trực tiếp: mỗi bên là một làn dọc, mỗi bước là một mũi tên giữa hai làn.
// Bộ vẽ chỉ nhận dữ liệu (làn, bước), không biết gì về logic thanh toán.

import { h } from '../common/dom.js';

const KIND_TITLES = {
  request: 'Yêu cầu',
  response: 'Phản hồi',
  redirect: 'Chuyển hướng hoặc thao tác của khách',
  internal: 'Xử lý nội bộ',
};

export function createSequence({ onSelect }) {
  const headEl = h('div', { class: 'seq-head' });
  const bodyEl = h('ol', { class: 'seq-body' });
  const scroller = h('div', { class: 'seq-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Sơ đồ tuần tự của giao dịch' }, headEl, bodyEl);
  const emptyEl = h(
    'div',
    { class: 'seq-empty' },
    h('p', null, 'Chọn phương thức rồi bấm Thanh toán.'),
    h('p', { class: 'muted' }, 'Mỗi tin nhắn giữa các bên sẽ hiện ở đây, theo đúng thứ tự xảy ra.'),
  );
  const element = h('div', { class: 'seq' }, emptyEl, scroller);

  let lanes = [];
  let selected = null;
  const rows = [];

  function laneIndex(key) {
    return lanes.findIndex((l) => l.key === key);
  }

  function select(i) {
    selected?.classList.remove('is-selected');
    selected = rows[i] ?? null;
    selected?.classList.add('is-selected');
    selected?.setAttribute('aria-current', 'step');
  }

  return {
    element,

    /** Chuẩn bị làn cho một lần chạy mới. */
    start(nextLanes) {
      lanes = nextLanes;
      rows.length = 0;
      selected = null;
      element.classList.add('has-flow');
      element.style.setProperty('--n', lanes.length);
      headEl.replaceChildren(...lanes.map((l) => h('div', { class: 'seq-actor' }, h('strong', null, l.name), h('span', null, l.sub))));
      bodyEl.replaceChildren();
    },

    reset() {
      lanes = [];
      rows.length = 0;
      selected = null;
      element.classList.remove('has-flow');
      headEl.replaceChildren();
      bodyEl.replaceChildren();
    },

    addPhase(phase, { waiting = false, onContinue } = {}) {
      const button =
        waiting && onContinue
          ? h(
              'button',
              {
                type: 'button',
                class: 'btn btn-primary btn-small',
                onClick: () => {
                  button.disabled = true;
                  onContinue();
                },
              },
              phase.trigger,
            )
          : null;
      const el = h(
        'li',
        { class: `seq-phase${waiting ? ' is-waiting' : ''}` },
        h('span', { class: 'seq-phase-title' }, phase.title),
        waiting && h('span', { class: 'seq-phase-wait' }, 'Bước này không tự xảy ra ngay. Cửa hàng hoặc hệ thống phải kích hoạt:'),
        button,
      );
      bodyEl.append(el);
      scrollDown();
      return {
        settle() {
          el.classList.remove('is-waiting');
          el.querySelector('.seq-phase-wait')?.remove();
          button?.remove();
        },
      };
    },

    addStep(step, number) {
      const a = laneIndex(step.from);
      const b = laneIndex(step.to);
      const self = a === b;
      const from = Math.min(a, b);
      const to = Math.max(a, b);

      // Nhãn chiếm các cột từ `from` đến `to`; bước nội bộ chiếm thêm một cột bên cạnh.
      let labelStart = from + 1;
      let labelEnd = to + 2;
      let labelSide = 'center';
      if (self) {
        if (a >= lanes.length - 2) {
          labelStart = a;
          labelEnd = a + 2;
          labelSide = 'end';
        } else {
          labelEnd = a + 3;
          labelSide = 'start';
        }
      }

      const label = h('span', { class: `seq-label align-${labelSide}`, style: { 'grid-column': `${labelStart} / ${labelEnd}` } }, step.label);
      const arrow = self
        ? h('span', { class: 'seq-self', style: { 'grid-column': `${a + 1} / ${a + 2}` } })
        : h('span', {
            class: `seq-arrow dir-${a < b ? 'right' : 'left'}`,
            style: { 'grid-column': `${from + 1} / ${to + 2}`, '--span': to - from + 1 },
          });
      const badge = h('span', { class: 'seq-num num', style: { 'grid-column': `${a + 1} / ${a + 2}` }, 'aria-hidden': 'true' }, number);

      const i = rows.length;
      const li = h(
        'li',
        {
          class: `seq-step kind-${step.kind}${step.tone ? ` tone-${step.tone}` : ''}`,
          'aria-label': `Bước ${number}: ${step.label}`,
        },
        h(
          'button',
          {
            type: 'button',
            class: 'seq-hit',
            title: KIND_TITLES[step.kind],
            onClick: () => {
              select(i);
              onSelect?.(i);
            },
          },
          label,
          arrow,
          badge,
        ),
      );
      rows.push(li);
      bodyEl.append(li);
      select(i);
      scrollDown();
      return i;
    },

    select,
  };

  function scrollDown() {
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}
