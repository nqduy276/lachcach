// Biểu đồ "tiền đi về đâu": một thanh 100% tổng tiền, phần phí ở bên trái, phần shop nhận ở bên phải,
// kèm bảng chi tiết để đọc chính xác từng khoản (không chỉ dựa vào màu).

import { PARTIES } from '#shared/data/feeSchedules.js';
import { formatMoney } from '#shared/domain/money.js';

import { h } from '../common/dom.js';

const pct = (value) => `${(value * 100).toFixed(2).replace('.', ',')}%`;

export function feeBar(fees, { compact = false, list = true } = {}) {
  const segments = [
    ...fees.lines.map((l) => ({ label: l.label, color: PARTIES[l.party].color, amount: l.amountMinor, pct: l.pct, fixed: l.fixedMinor, note: l.note })),
    { label: 'Cửa hàng nhận', color: 'var(--c-net)', amount: fees.netMinor, net: true },
  ];

  const summary = `Tổng ${formatMoney(fees.grossMinor, 'VND')}: phí ${formatMoney(fees.totalFeeMinor, 'VND')} (${pct(fees.feePct)}), cửa hàng nhận ${formatMoney(fees.netMinor, 'VND')}.`;

  const bar = h(
    'div',
    { class: 'feebar', role: 'img', 'aria-label': summary },
    segments.map((s) => h('span', { class: `feebar-seg${s.net ? ' is-net' : ''}`, style: { flex: `${Math.max(s.amount, 1)} 1 0`, background: s.color } })),
  );

  const rows = segments.map((s) =>
    h(
      'li',
      { class: s.net ? 'is-net' : '' },
      h('span', { class: 'swatch', style: { background: s.color }, 'aria-hidden': 'true' }),
      h('span', { class: 'fee-label' }, s.label, !compact && s.note && h('small', null, s.note)),
      h('span', { class: 'fee-rate num' }, s.net ? '' : `${pct(s.pct)}${s.fixed ? ` + ${formatMoney(s.fixed, 'VND')}` : ''}`),
      h('span', { class: 'fee-amount num' }, formatMoney(s.amount, 'VND')),
    ),
  );

  if (!list) return bar;

  return h(
    'div',
    { class: 'feebreak' },
    bar,
    h('ul', { class: 'fee-list' }, rows),
    h(
      'p',
      { class: 'fee-total' },
      h('span', null, 'Tổng phí'),
      h('strong', { class: 'num' }, `${formatMoney(fees.totalFeeMinor, 'VND')} (${pct(fees.feePct)})`),
    ),
  );
}
