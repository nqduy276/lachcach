// Giao diện của "Hậu trường": bảng điều khiển phía sau cửa hàng, chỉ xuất hiện khi người trình bày mở nó
// (chân trang hoặc Alt + Shift + H). Khi đang trình diễn, nút nhỏ ở góc dưới bên trái cho phép mở lại.
// Ba thẻ: Kịch bản (chọn thẻ thử, mã giảm giá), Nhật ký (từng bước của giao dịch vừa chạy, có cả dữ liệu thông điệp),
// Đơn hàng (giả lập shop giao hàng, quyết toán và xem tiền chia cho ai).

import { PROMOS } from '#shared/commerce/pricing.js';
import { PARTIES } from '#shared/data/feeSchedules.js';
import { METHODS } from '#shared/data/methods.js';
import { formatPan } from '#shared/domain/cards.js';
import { STATE_LABELS } from '#shared/domain/payment.js';

import { h } from '../../common/dom.js';
import { vndText } from '../logic/format.js';
import { orderControls, replayOrder, runControl } from '../logic/orderTools.js';
import { backstage, DEMO_OTP, SCENARIOS } from '../state/backstage-state.js';
import { store } from '../state/store.js';
import { toast } from './components.js';
import { icon } from './icons.js';

const TABS = [
  ['scenario', 'Kịch bản'],
  ['log', 'Nhật ký'],
  ['order', 'Đơn hàng'],
];

// ── Thẻ "Kịch bản" ────────────────────────────────────────────────
function scenarioTab() {
  const options = SCENARIOS.map((s) => {
    const input = h('input', { type: 'radio', name: 'bs-scenario', value: s.id, onChange: () => backstage.setScenario(s.id) });
    const label = h(
      'label',
      { class: 'bs-option' },
      input,
      h('span', null, h('strong', null, s.label), h('small', null, s.note), h('code', null, formatPan(s.pan))),
    );
    return { s, input, label };
  });

  const promos = Object.values(PROMOS).map((p) =>
    h(
      'button',
      {
        type: 'button',
        class: 'bs-chip',
        title: p.label,
        onClick: () => {
          store.actions.setPromo(p.code);
          toast(`Đã áp dụng mã ${p.code}`);
        },
      },
      p.code,
    ),
  );

  const el = h(
    'div',
    { class: 'bs-pane' },
    h('p', { class: 'bs-lead' }, 'Chọn thẻ thử cho lần thanh toán tiếp theo. Ô nhập thẻ ở bước thanh toán sẽ tự điền theo lựa chọn này.'),
    h(
      'div',
      { class: 'bs-options', role: 'radiogroup', 'aria-label': 'Kịch bản thanh toán' },
      options.map((o) => o.label),
    ),
    h('p', { class: 'bs-note' }, 'PayPal, ví điện thoại và VietQR: chọn Đồng ý, Hủy hoặc để mã QR hết hạn ngay trong cửa sổ xác thực.'),
    h('h3', null, 'Mã dùng cho buổi demo'),
    h(
      'dl',
      { class: 'bs-facts' },
      h('div', null, h('dt', null, 'OTP đúng'), h('dd', null, h('code', null, DEMO_OTP))),
      h('div', null, h('dt', null, 'Mã giảm giá'), h('dd', { class: 'bs-chips' }, promos)),
    ),
  );

  return {
    el,
    update(state) {
      for (const { s, input } of options) input.checked = s.id === state.scenarioId;
    },
  };
}

// ── Thẻ "Nhật ký" ─────────────────────────────────────────────────
const STATUS_LABELS = { running: 'Đang chạy', done: 'Hoàn tất phần của khách', failed: 'Không thành công' };

function logTab() {
  const head = h('div', { class: 'bs-run' });
  const list = h('ol', { class: 'bs-steps' });
  const empty = h(
    'p',
    { class: 'bs-empty' },
    'Chưa có giao dịch nào. Hãy thanh toán một đơn hàng: từng thông điệp giữa khách, cổng thanh toán, ngân hàng và mạng thẻ sẽ hiện ở đây.',
  );
  const foot = h('p', { class: 'bs-foot' }, h('a', { href: './cach-hoat-dong.html#/demo' }, 'Mở sơ đồ tuần tự đầy đủ ở trang Cách hoạt động'));
  const el = h('div', { class: 'bs-pane' }, empty, head, list, foot);
  let rendered = 0;
  let runId = null;

  const row = (e) =>
    h(
      'li',
      null,
      h(
        'details',
        { class: `bs-step${e.tone ? ` tone-${e.tone}` : ''}` },
        h(
          'summary',
          null,
          h('span', { class: 'bs-n num' }, e.n),
          h('span', { class: 'bs-label' }, e.label, h('small', null, e.internal ? `${e.from} tự xử lý` : `${e.from} gửi ${e.to}`)),
        ),
        h(
          'div',
          { class: 'bs-detail' },
          e.why ? h('p', null, e.why) : null,
          Object.keys(e.payload).length ? h('pre', null, JSON.stringify(e.payload, null, 2)) : null,
        ),
      ),
    );

  return {
    el,
    update(state) {
      const run = state.run;
      empty.hidden = Boolean(run);
      head.hidden = !run;
      list.hidden = !run;
      if (!run) return;
      if (runId !== run.orderId) {
        runId = run.orderId;
        rendered = 0;
        list.replaceChildren();
      }
      head.replaceChildren(
        h('p', { class: 'bs-run-title' }, run.title),
        h(
          'p',
          { class: 'bs-run-meta' },
          h('span', { class: 'num' }, run.orderId),
          ` · ${run.amountText} · `,
          h('span', { class: `bs-status is-${run.status}` }, STATUS_LABELS[run.status]),
          run.state !== 'INIT' && ` · ${STATE_LABELS[run.state]}`,
        ),
      );
      for (const entry of run.log.slice(rendered)) list.append(row(entry));
      if (run.log.length > rendered) {
        rendered = run.log.length;
        const body = el.closest('.bs-body');
        if (body) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
      }
    },
  };
}

// ── Thẻ "Đơn hàng" ────────────────────────────────────────────────
function currentOrder() {
  const id = /^#\/don-hang\/([^/?]+)/.exec(location.hash)?.[1];
  const { orders } = store.get();
  return orders.find((o) => o.id === id) ?? orders[0] ?? null;
}

function orderTab() {
  const el = h('div', { class: 'bs-pane' });
  return {
    el,
    update() {
      const order = currentOrder();
      if (!order) {
        el.replaceChildren(
          h('p', { class: 'bs-empty' }, 'Chưa có đơn hàng. Đặt một đơn rồi quay lại đây để giả lập phần việc của cửa hàng sau khi khách đã trả tiền.'),
        );
        return;
      }
      const state = order.payment.state;
      const method = METHODS[order.payment.method];
      const controls = orderControls(order);
      const fees = order.payment.ctx.fees;
      el.replaceChildren(
        h('p', { class: 'bs-run-title' }, 'Đơn ', h('span', { class: 'num' }, order.id)),
        h('p', { class: 'bs-run-meta' }, `${method.name} · `, h('span', { class: 'bs-status is-done' }, STATE_LABELS[state])),
        h(
          'ol',
          { class: 'bs-stages' },
          [
            ['AUTHORIZED', 'Ủy quyền'],
            ['CAPTURED', 'Ghi nhận'],
            ['SETTLED', 'Quyết toán'],
          ].map(([s, label], i, all) => h('li', { class: all.findIndex(([k]) => k === state) > i ? 'is-done' : s === state ? 'is-current' : '' }, label)),
        ),
        h('p', { class: 'bs-lead' }, h('strong', null, 'Tiền đang ở đâu? '), method.moneyNotes[state] ?? ''),
        controls.length
          ? h(
              'div',
              { class: 'bs-actions' },
              controls.map((c) =>
                h('button', { type: 'button', class: `bs-btn${c.primary ? ' is-primary' : ''}`, onClick: () => runControl(order, c.id) }, c.label),
              ),
            )
          : h('p', { class: 'bs-note' }, 'Vòng đời thanh toán của đơn này đã hoàn tất.'),
        state === 'SETTLED' && fees
          ? h(
              'div',
              { class: 'bs-payout' },
              h('h3', null, 'Tiền đã chia như thế nào'),
              h(
                'ul',
                null,
                fees.lines.map((l) =>
                  h(
                    'li',
                    null,
                    h('span', { class: 'swatch', style: { background: PARTIES[l.party].color }, 'aria-hidden': 'true' }),
                    h('span', null, l.label),
                    h('strong', { class: 'num' }, `−${vndText(l.amountMinor)}`),
                  ),
                ),
                h(
                  'li',
                  { class: 'is-net' },
                  h('span', { class: 'swatch', style: { background: 'var(--c-net)' }, 'aria-hidden': 'true' }),
                  h('span', null, 'Cửa hàng nhận'),
                  h('strong', { class: 'num' }, vndText(fees.netMinor)),
                ),
              ),
            )
          : null,
        h('button', { type: 'button', class: 'bs-btn', onClick: () => replayOrder(order) }, 'Xem giao dịch này qua từng bước'),
      );
    },
  };
}

// ── Khung ─────────────────────────────────────────────────────────
export function mountBackstage(parent) {
  const toggle = h(
    'button',
    { type: 'button', class: 'bs-toggle', 'aria-expanded': 'false', 'aria-controls': 'bs-panel', onClick: () => backstage.toggle() },
    icon('terminal', { size: 18 }),
    h('span', null, 'Hậu trường'),
  );
  const tabs = new Map([
    ['scenario', scenarioTab()],
    ['log', logTab()],
    ['order', orderTab()],
  ]);
  const tabButtons = TABS.map(([id, label]) =>
    h('button', { type: 'button', role: 'tab', class: 'bs-tab', id: `bs-tab-${id}`, 'aria-controls': 'bs-body', onClick: () => backstage.setTab(id) }, label),
  );
  const body = h('div', { class: 'bs-body', id: 'bs-body', role: 'tabpanel' });
  const panel = h(
    'aside',
    { id: 'bs-panel', class: 'bs-panel', 'aria-label': 'Hậu trường', hidden: true },
    h(
      'header',
      { class: 'bs-head' },
      h('div', null, h('h2', null, 'Hậu trường'), h('p', null, 'Phần chạy phía sau cửa hàng')),
      h('button', { type: 'button', class: 'bs-close', 'aria-label': 'Đóng Hậu trường', onClick: () => backstage.close() }, icon('close', { size: 18 })),
    ),
    h('div', { class: 'bs-tabs', role: 'tablist' }, tabButtons),
    body,
    h(
      'footer',
      { class: 'bs-links' },
      h('a', { href: './cach-hoat-dong.html' }, 'Trang Cách hoạt động'),
      h('a', { href: '#/quan-tri', onClick: () => backstage.close() }, 'Khu quản trị'),
      h('button', { type: 'button', onClick: () => backstage.exit() }, 'Thoát trình diễn'),
    ),
  );
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      backstage.close();
      toggle.focus();
    }
  });
  parent.append(toggle, panel);

  let shown = null;
  function render(state) {
    const open = state.open;
    document.documentElement.toggleAttribute('data-presenter', state.presenter);
    toggle.hidden = !state.presenter;
    toggle.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (!open) return;
    if (shown !== state.tab) {
      shown = state.tab;
      body.replaceChildren(tabs.get(state.tab).el);
    }
    TABS.forEach(([id], i) => {
      tabButtons[i].setAttribute('aria-selected', String(id === state.tab));
    });
    for (const tab of tabs.values()) tab.update(state);
  }

  backstage.subscribe(render);
  store.subscribe(() => backstage.get().open && tabs.get('order').update(backstage.get()));
  addEventListener('hashchange', () => backstage.get().open && tabs.get('order').update(backstage.get()));
  // Thẻ nhật ký giữ đủ dữ liệu ngay cả khi đóng bảng: cập nhật lần đầu để mở ra là thấy đầy đủ.
  backstage.subscribe((state) => {
    if (!state.open) tabs.get('log').update(state);
  });
  render(backstage.get());
}
