// Cột bên trái của màn hình demo: giỏ hàng, nước của khách, phương thức và biểu mẫu thanh toán.
// Không biết gì về luồng thanh toán: chỉ thu thập lựa chọn rồi gọi onPay(values).

import { cartTotalVnd, DEFAULT_CART, DEMO_PRODUCT_IDS, PRODUCTS, STORE } from '#shared/data/catalog.js';
import { COUNTRIES } from '#shared/data/countries.js';
import { METHOD_LIST, methodAvailability, METHODS } from '#shared/data/methods.js';
import { BEHAVIOUR_LABELS, TEST_CARDS } from '#shared/data/testCards.js';
import { detectNetwork, formatExpiry, formatPan, validateCard } from '#shared/domain/cards.js';
import { convert, formatMoney, toMinor } from '#shared/domain/money.js';

import { fill, h } from '../common/dom.js';

const WALLET_CARDS = TEST_CARDS.filter((c) => ['success', 'insufficient_funds'].includes(c.behaviour)).filter((c) => c.pan !== '5555555555554444');

/**
 * @param {{ onPay: Function, initial?: { cart?: object, country?: string, method?: string, pan?: string,
 *   extras?: { label: string, vnd: number }[] } }} options
 *   `initial` dùng khi mở từ đơn hàng ở cửa hàng: điền sẵn giỏ, nước, phương thức và khoản phụ (vận chuyển, giảm giá).
 */
export function createCheckout({ onPay, initial }) {
  const state = {
    cart: { ...(initial?.cart ?? DEFAULT_CART) },
    extras: initial?.extras ?? [],
    country: initial?.country ?? 'VN',
    method: initial?.method ?? 'card',
    pan: initial?.pan && initial.method !== 'wallet' ? initial.pan : TEST_CARDS[0].pan,
    expiry: '12/34',
    cvc: '123',
    name: 'NGUYEN VAN A',
    walletPan: initial?.method === 'wallet' && initial.pan ? initial.pan : WALLET_CARDS[0].pan,
    errors: {},
    busy: false,
  };

  const currency = () => COUNTRIES[state.country].currency;
  const totalVnd = () => cartTotalVnd(state.cart) + state.extras.reduce((sum, e) => sum + e.vnd, 0);
  const amountMinor = () => convert(toMinor(totalVnd(), 'VND'), 'VND', currency());

  const linesEl = h('ul', { class: 'cart-lines' });
  const totalEl = h('div', { class: 'cart-total' });
  const countryEl = h(
    'select',
    {
      id: 'country',
      onChange: (e) => {
        state.country = e.target.value;
        if (!methodAvailability(state.method, state.country).ok) state.method = 'card';
        renderAll();
      },
    },
    Object.values(COUNTRIES).map((c) => h('option', { value: c.code, selected: c.code === state.country }, `${c.name} (${c.currency})`)),
  );
  const methodsEl = h('div', { class: 'method-list', role: 'radiogroup', 'aria-label': 'Phương thức thanh toán' });
  const panelEl = h('div', { class: 'method-panel' });
  const submitEl = h('button', { class: 'btn btn-primary pay-button', type: 'submit' });
  const hintEl = h('p', { class: 'field-hint', id: 'pay-hint' });

  const form = h(
    'form',
    {
      class: 'checkout',
      novalidate: true,
      onSubmit: (e) => {
        e.preventDefault();
        submit();
      },
    },
    h('header', { class: 'checkout-head' }, h('h2', null, 'Giỏ hàng'), h('p', { class: 'muted' }, `${STORE.name}: ${STORE.tagline}`)),
    linesEl,
    h(
      'div',
      { class: 'field' },
      h('label', { htmlFor: 'country' }, 'Thẻ hoặc tài khoản của khách ở'),
      countryEl,
      h('p', { class: 'field-hint' }, 'Chỉ để so sánh cơ chế: cửa hàng chỉ giao trong nước Việt Nam. PayPal luôn đi đường quốc tế dù chọn nước nào.'),
    ),
    totalEl,
    h('fieldset', { class: 'methods' }, h('legend', null, 'Phương thức thanh toán'), methodsEl),
    panelEl,
    submitEl,
    hintEl,
    h('p', { class: 'sim-note' }, 'Đây là mô phỏng. Không có tiền thật nào di chuyển và dữ liệu nhập ở đây không rời khỏi trình duyệt của bạn.'),
  );

  // ── Vẽ từng phần ────────────────────────────────────────────────
  function renderLines() {
    const shown = PRODUCTS.filter((p) => (state.cart[p.id] ?? 0) > 0 || DEMO_PRODUCT_IDS.includes(p.id));
    linesEl.replaceChildren(
      ...shown.map((p) => {
        const qty = state.cart[p.id] ?? 0;
        const lineMinor = convert(toMinor(p.priceVnd * qty, 'VND'), 'VND', currency());
        const step = (delta, label) =>
          h(
            'button',
            {
              type: 'button',
              class: 'stepper-btn',
              'aria-label': `${label} ${p.name}`,
              disabled: state.busy || (delta < 0 && qty === 0),
              onClick: () => {
                state.cart[p.id] = Math.max(0, qty + delta);
                renderAll();
              },
            },
            delta < 0 ? '−' : '+',
          );
        return h(
          'li',
          null,
          h('span', { class: 'cart-name' }, p.name),
          h('span', { class: 'stepper' }, step(-1, 'Bớt'), h('output', { class: 'num', 'aria-label': `Số lượng ${p.name}` }, qty), step(1, 'Thêm')),
          h('span', { class: 'cart-price num' }, qty ? formatMoney(lineMinor, currency()) : ''),
        );
      }),
      ...state.extras.map((e) =>
        h(
          'li',
          { class: 'cart-extra' },
          h('span', { class: 'cart-name' }, e.label),
          h('span'),
          h('span', { class: 'cart-price num' }, formatMoney(convert(toMinor(e.vnd, 'VND'), 'VND', currency()), currency())),
        ),
      ),
    );
  }

  function renderTotal() {
    const foreign = currency() !== 'VND';
    fill(
      totalEl,
      h('div', { class: 'cart-total-row' }, h('span', null, 'Tổng cộng'), h('strong', { class: 'num' }, formatMoney(amountMinor(), currency()))),
      foreign &&
        h(
          'p',
          { class: 'muted small' },
          `Niêm yết ${formatMoney(totalVnd(), 'VND')}. Khách trả bằng ${currency()}, cửa hàng nhận VND theo tỷ giá minh họa cố định.`,
        ),
    );
  }

  function renderMethods() {
    methodsEl.replaceChildren(
      ...METHOD_LIST.map((m) => {
        const availability = methodAvailability(m.id, state.country);
        const checked = state.method === m.id;
        return h(
          'label',
          { class: `method${checked ? ' is-checked' : ''}${availability.ok ? '' : ' is-disabled'}` },
          h('input', {
            type: 'radio',
            name: 'method',
            value: m.id,
            checked,
            disabled: !availability.ok || state.busy,
            onChange: () => {
              state.method = m.id;
              state.errors = {};
              renderAll();
            },
          }),
          h('span', { class: 'method-name' }, m.name),
          h('span', { class: 'method-tag' }, availability.ok ? m.kind : 'Không khả dụng'),
          h('span', { class: 'method-desc' }, availability.ok ? m.tagline : availability.reason),
        );
      }),
    );
  }

  function field(id, label, value, opts = {}) {
    const error = state.errors[opts.key ?? id];
    return h(
      'div',
      { class: `field${opts.class ? ` ${opts.class}` : ''}` },
      h('label', { htmlFor: `f-${id}` }, label),
      h('input', {
        id: `f-${id}`,
        value,
        inputMode: opts.inputMode,
        autocomplete: opts.autocomplete ?? 'off',
        placeholder: opts.placeholder,
        maxLength: opts.maxLength,
        disabled: state.busy,
        'aria-invalid': error ? 'true' : null,
        'aria-describedby': error ? `e-${id}` : null,
        onInput: (e) => {
          const next = opts.format ? opts.format(e.target.value) : e.target.value;
          e.target.value = next;
          state[opts.key ?? id] = next;
          if (opts.key === 'pan') updateNetworkBadge();
        },
      }),
      error && h('p', { class: 'field-error', id: `e-${id}` }, error),
    );
  }

  const networkBadge = h('span', { class: 'network-badge' });
  function updateNetworkBadge() {
    const net = detectNetwork(state.pan);
    networkBadge.textContent = net.id === 'unknown' ? '' : net.label;
  }

  function chips(cards, key) {
    return h(
      'div',
      { class: 'chips', role: 'group', 'aria-label': 'Thẻ thử' },
      cards.map((c) =>
        h(
          'button',
          {
            type: 'button',
            class: `chip${state[key] === c.pan ? ' is-on' : ''}`,
            disabled: state.busy,
            'aria-pressed': state[key] === c.pan ? 'true' : 'false',
            onClick: () => {
              state[key] = c.pan;
              state.errors = {};
              renderPanel();
            },
          },
          h('span', { class: 'chip-label' }, c.label),
          h('span', { class: 'chip-pan num' }, formatPan(c.pan)),
        ),
      ),
    );
  }

  function renderPanel() {
    const m = METHODS[state.method];
    if (state.method === 'card') {
      updateNetworkBadge();
      panelEl.replaceChildren(
        h('p', { class: 'chips-title' }, 'Thẻ thử ', h('span', { class: 'muted' }, '(số thử nghiệm công khai, không phải thẻ thật)')),
        chips(TEST_CARDS, 'pan'),
        field('pan', 'Số thẻ', formatPan(state.pan), { key: 'pan', inputMode: 'numeric', autocomplete: 'cc-number', maxLength: 23, format: formatPan }),
        networkBadge,
        h(
          'div',
          { class: 'field-row' },
          field('expiry', 'Hạn (MM/YY)', state.expiry, {
            inputMode: 'numeric',
            autocomplete: 'cc-exp',
            placeholder: 'MM/YY',
            maxLength: 5,
            format: formatExpiry,
          }),
          field('cvc', 'CVC', state.cvc, { inputMode: 'numeric', autocomplete: 'cc-csc', maxLength: 4 }),
        ),
        field('name', 'Tên trên thẻ', state.name, { autocomplete: 'cc-name' }),
        h('p', { class: 'muted small' }, 'Trên web thật, bốn ô này là một khung nhúng của cổng thanh toán. Số thẻ không đi qua server của cửa hàng.'),
      );
    } else if (state.method === 'wallet') {
      panelEl.replaceChildren(
        h('p', { class: 'chips-title' }, 'Thẻ trong ví thử'),
        chips(WALLET_CARDS, 'walletPan'),
        h('p', { class: 'muted small' }, 'Bạn sẽ xác nhận bằng Face ID hoặc vân tay trong một cửa sổ mô phỏng.'),
      );
    } else {
      panelEl.replaceChildren(h('p', { class: 'muted' }, m.tagline), h('p', { class: 'muted small' }, methodHint(state.method)));
    }
  }

  function methodHint(id) {
    if (id === 'paypal') return 'Bạn sẽ chọn "Đồng ý" hoặc "Hủy" trong cửa sổ PayPal mô phỏng để xem hai nhánh.';
    if (id === 'vietqr') return 'Mã QR trong demo chỉ để minh họa và không quét được bằng app thật.';
    return '';
  }

  function renderSubmit() {
    const empty = totalVnd() === 0;
    submitEl.disabled = state.busy || empty;
    submitEl.textContent = state.busy ? 'Đang xử lý' : `Thanh toán ${formatMoney(amountMinor(), currency())}`;
    hintEl.textContent = empty ? 'Chọn ít nhất một sản phẩm để thanh toán.' : '';
  }

  function renderAll() {
    renderLines();
    renderTotal();
    renderMethods();
    renderPanel();
    renderSubmit();
  }

  function submit() {
    if (state.method === 'card') {
      state.errors = validateCard({ pan: state.pan, expiry: state.expiry, cvc: state.cvc, name: state.name });
      if (Object.keys(state.errors).length) {
        renderPanel();
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
    }
    state.errors = {};
    onPay({
      method: state.method,
      country: state.country,
      totalVnd: totalVnd(),
      pan: state.method === 'wallet' ? state.walletPan : state.pan,
    });
  }

  renderAll();

  return {
    element: form,
    setBusy(busy) {
      state.busy = busy;
      renderLines();
      renderMethods();
      renderPanel();
      renderSubmit();
    },
    describeBehaviour: (pan) => BEHAVIOUR_LABELS[TEST_CARDS.find((c) => c.pan === pan)?.behaviour ?? 'success'],
  };
}
