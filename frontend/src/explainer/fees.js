// Trang "Phí và so sánh": cùng một đơn hàng, mỗi phương thức để lại cho shop bao nhiêu và tiền về sau bao lâu.
// Dùng đúng hàm computeFees của demo nên số ở đây khớp với biên nhận.

import { COUNTRIES } from '#shared/data/countries.js';
import { METHOD_LIST, methodAvailability } from '#shared/data/methods.js';
import { createPaymentContext } from '#shared/domain/context.js';
import { formatMoney } from '#shared/domain/money.js';

import { h } from '../common/dom.js';
import { feeBar } from './feeBar.js';

const PRESETS = [200_000, 1_000_000, 5_000_000, 20_000_000];
const pct = (v) => `${(v * 100).toFixed(2).replace('.', ',')}%`;

function feesFor(method, country, totalVnd) {
  if (!methodAvailability(method, country).ok) return null;
  return createPaymentContext({ orderId: 'ORD-FEES01', method, country, totalVnd, pan: '4242424242424242' }).fees;
}

export function mountFees(root) {
  const state = { amount: 500_000, country: 'VN' };

  const results = h('div', { class: 'fee-rows' });
  const table = h('div', { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Tổng phí hiệu dụng theo giá trị đơn, cuộn ngang nếu cần' });

  const amountInput = h('input', {
    id: 'fee-amount',
    type: 'number',
    min: 10000,
    step: 10000,
    value: state.amount,
    inputMode: 'numeric',
    onInput: (e) => {
      state.amount = Math.max(10000, Number(e.target.value) || 0);
      render();
    },
  });

  const countrySelect = h(
    'select',
    {
      id: 'fee-country',
      onChange: (e) => {
        state.country = e.target.value;
        render();
      },
    },
    Object.values(COUNTRIES).map((c) => h('option', { value: c.code, selected: c.code === state.country }, `${c.name} (${c.currency})`)),
  );

  const presetButtons = PRESETS.map((value) =>
    h(
      'button',
      {
        type: 'button',
        class: 'chip-btn',
        onClick: () => {
          state.amount = value;
          amountInput.value = value;
          render();
        },
      },
      formatMoney(value, 'VND'),
    ),
  );

  function renderRows() {
    results.replaceChildren(
      ...METHOD_LIST.map((m) => {
        const availability = methodAvailability(m.id, state.country);
        const fees = feesFor(m.id, state.country, state.amount);
        if (!fees) {
          return h(
            'article',
            { class: 'fee-row is-off' },
            h('header', null, h('h3', null, m.name), h('p', { class: 'muted' }, availability.reason ?? 'Không có biểu phí cho trường hợp này.')),
          );
        }
        return h(
          'article',
          { class: 'fee-row' },
          h(
            'header',
            null,
            h('div', null, h('h3', null, m.name), h('p', { class: 'muted small' }, m.kind)),
            h(
              'div',
              { class: 'fee-net' },
              h('strong', { class: 'num' }, formatMoney(fees.netMinor, 'VND')),
              h('span', { class: 'muted small' }, `cửa hàng nhận, phí ${pct(fees.feePct)}`),
            ),
          ),
          feeBar(fees, { list: false }),
          h(
            'dl',
            { class: 'fee-facts' },
            h('div', null, h('dt', null, 'Tiền về'), h('dd', null, m.settlement)),
            h('div', null, h('dt', null, 'Tranh chấp'), h('dd', null, m.dispute)),
          ),
          h('details', null, h('summary', null, 'Chi tiết từng khoản phí'), feeBar(fees)),
        );
      }),
    );
  }

  function renderTable() {
    const head = h('tr', null, h('th', { scope: 'col' }, 'Phương thức'), ...PRESETS.map((v) => h('th', { scope: 'col', class: 'num' }, formatMoney(v, 'VND'))));
    const body = METHOD_LIST.map((m) =>
      h(
        'tr',
        null,
        h('th', { scope: 'row' }, m.name),
        ...PRESETS.map((v) => {
          const f = feesFor(m.id, state.country, v);
          return h('td', { class: 'num' }, f ? pct(f.feePct) : 'Không khả dụng');
        }),
      ),
    );
    table.replaceChildren(h('table', null, h('thead', null, head), h('tbody', null, body)));
  }

  function render() {
    renderRows();
    renderTable();
  }

  // Bảng so sánh định tính
  const rows = [
    ['Mô hình', 'model'],
    ['Xác thực', 'authentication'],
    ['Cửa hàng có thấy dữ liệu thẻ không', 'cardData'],
    ['Tranh chấp', 'dispute'],
    ['Phạm vi', 'reach'],
    ['Tiền về sau', 'settlement'],
  ];
  const compare = h(
    'div',
    { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng so sánh các phương thức, cuộn ngang nếu cần' },
    h(
      'table',
      { class: 'compare' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, ''), ...METHOD_LIST.map((m) => h('th', { scope: 'col' }, m.name)))),
      h(
        'tbody',
        null,
        rows.map(([label, key]) => h('tr', null, h('th', { scope: 'row' }, label), ...METHOD_LIST.map((m) => h('td', null, m[key])))),
      ),
    ),
  );

  root.append(
    h(
      'section',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('h1', null, 'Cùng một đơn hàng, cửa hàng nhận về bao nhiêu?'),
        h(
          'p',
          null,
          'Đổi giá trị đơn và nước của khách để xem phí thay đổi ra sao. Đơn nhỏ chịu tỷ lệ phí cao hơn vì phí cố định. PayPal luôn đi đường quốc tế nên thêm phí giao dịch quốc tế và chênh lệch tỷ giá, kể cả khi khách ở Việt Nam; thẻ do ngân hàng nước ngoài phát hành cũng chịu phí xuyên biên giới.',
        ),
      ),
      h(
        'div',
        { class: 'fee-controls' },
        h(
          'div',
          { class: 'field' },
          h('label', { htmlFor: 'fee-amount' }, 'Giá trị đơn hàng (VND)'),
          amountInput,
          h('div', { class: 'chip-row' }, presetButtons),
        ),
        h('div', { class: 'field' }, h('label', { htmlFor: 'fee-country' }, 'Thẻ hoặc tài khoản của khách ở'), countrySelect),
      ),
      results,
      h(
        'p',
        { class: 'note' },
        'Tỷ lệ phí là số minh họa để học cách chia phí. Riêng dòng PayPal lấy theo trang phí merchant của PayPal Việt Nam (4,40% cộng phí cố định 0,30 USD, trang cập nhật 28/05/2026). Tỷ giá cố định, không phải tỷ giá thời gian thực.',
      ),
      h('h2', null, 'Tổng phí hiệu dụng theo giá trị đơn'),
      h('p', { class: 'muted' }, 'Phí cố định làm đơn nhỏ tốn kém hơn đơn lớn. So sánh cột 200.000 ₫ với cột 20.000.000 ₫.'),
      table,
      h('h2', null, 'So sánh định tính'),
      compare,
    ),
  );
  render();
}
