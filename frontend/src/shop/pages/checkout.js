// Thanh toán 3 bước: thông tin giao hàng, vận chuyển, thanh toán. Bước cuối chạy engine thanh toán thật
// (shared/flows) và chỉ tạo đơn khi ngân hàng ủy quyền hoặc tiền đã được ghi nhận.

import { track } from '#shared/commerce/events.js';
import { deliveryWindow, zoneFor } from '#shared/commerce/pricing.js';
import { METHOD_LIST, methodAvailability } from '#shared/data/methods.js';
import { detectNetwork, formatExpiry, formatPan, validateCard } from '#shared/domain/cards.js';
import { randomOrderId } from '#shared/domain/ids.js';

import { fill, h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { CHECKOUT_BLURB } from '../logic/friendly.js';
import { freshQuote, onQuote, pricedCart, refreshQuote, resetQuote, setQuoteMethod } from '../logic/live-pricing.js';
import { processPayment } from '../logic/payment.js';
import { accountStore } from '../state/account.js';
import { api } from '../state/api.js';
import { backstage } from '../state/backstage-state.js';
import { catalog, priceLocalCart } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { textField } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { miniArt } from '../ui/layout.js';
import { personalNote, promoBox, totals } from './cart.js';

export const title = 'Thanh toán';

const STEPS = ['Thông tin', 'Vận chuyển', 'Thanh toán'];

// Giữ ở cấp module để khi đổi nước giao (trang vẽ lại) khách không bị đưa về bước đầu.
let step = 1;
// Ô nhập thẻ được điền sẵn theo kịch bản đang chọn ở Hậu trường (mặc định: thẻ thành công).
const pay = {
  method: 'card',
  pan: formatPan(backstage.panFor('card')),
  expiry: '12/34',
  cvc: '123',
  name: '',
  walletPan: formatPan(backstage.panFor('wallet')),
  error: '',
  busy: false,
  live: '',
  orderId: '',
  needLogin: false,
};

const LIVE_ERRORS = {
  login_required: 'Email này đã có tài khoản nên bạn cần đăng nhập để đặt hàng.',
  not_ready: 'Cửa hàng đang hoàn tất thông tin nên chưa nhận đơn. Bạn vui lòng quay lại sau hoặc liên hệ cửa hàng.',
  not_persistent: 'Cửa hàng chưa nhận đơn lúc này. Bạn vui lòng thử lại sau hoặc liên hệ cửa hàng.',
  method_unavailable: 'Cách thanh toán này hiện không dùng được, bạn chọn cách khác nhé.',
  network: 'Không kết nối được máy chủ, đơn chưa được tạo. Bạn kiểm tra mạng rồi bấm đặt hàng lại.',
  timeout: 'Máy chủ phản hồi chậm, đơn có thể chưa được tạo. Bấm đặt hàng lại: hệ thống không tạo hai đơn.',
};

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v ?? '');

function validateInfo(info) {
  const e = {};
  if (!validEmail(info.email)) e.email = 'Nhập email hợp lệ, ví dụ ban@example.com.';
  if (!String(info.fullName ?? '').trim()) e.fullName = 'Nhập họ và tên người nhận.';
  if (String(info.phone ?? '').replace(/\D/g, '').length < 8) e.phone = 'Số điện thoại cần ít nhất 8 chữ số.';
  if (!String(info.address ?? '').trim()) e.address = 'Nhập địa chỉ nhận hàng.';
  if (!String(info.city ?? '').trim()) e.city = 'Nhập thành phố hoặc tỉnh.';
  return e;
}

export function mount(root) {
  track('checkout');
  const holder = h('section', { class: 'wrap checkout' });
  root.append(holder);

  const s0 = store.get();
  if (!priceLocalCart({ lines: s0.cart, country: s0.country }).items.length) {
    holder.append(
      h(
        'div',
        { class: 'empty-state' },
        icon('bag', { size: 56, stroke: 1.3 }),
        h('h1', null, 'Chưa có gì để thanh toán'),
        h('p', null, 'Giỏ hàng của bạn đang trống.'),
        h('a', { class: 'btn btn-primary btn-lg', href: '#/cua-hang' }, 'Xem cửa hàng'),
      ),
    );
    step = 1;
    return;
  }

  const stepper = h('ol', { class: 'steps' });
  const main = h('div', { class: 'checkout-main' });
  const summary = h('aside', { class: 'summary', 'aria-label': 'Tóm tắt đơn hàng' });
  holder.append(h('h1', null, 'Thanh toán'), stepper, h('div', { class: 'checkout-grid' }, main, summary));

  let errors = {};
  let needLogin = false; // email gõ vào đã có tài khoản: phải đăng nhập mới đặt được

  // ── Thanh các bước ───────────────────────────────────────────
  function paintSteps() {
    fill(
      stepper,
      ...STEPS.map((label, i) => {
        const n = i + 1;
        const state = n < step ? 'done' : n === step ? 'current' : 'todo';
        const content = [h('span', { class: 'step-dot num', 'aria-hidden': 'true' }, state === 'done' ? icon('check', { size: 14, stroke: 3 }) : n), label];
        return h(
          'li',
          { class: `is-${state}`, 'aria-current': state === 'current' ? 'step' : null },
          n < step ? h('button', { type: 'button', class: 'step-link', onClick: () => goto(n) }, ...content) : h('span', null, ...content),
        );
      }),
    );
  }

  function goto(n) {
    const direction = n >= step ? 'next' : 'prev';
    step = n;
    errors = {};
    // Điền sẵn tên in trên thẻ từ tên người nhận (bỏ dấu, viết hoa) cho đỡ gõ lại.
    if (n === 3 && !pay.name)
      pay.name = String(store.get().info.fullName ?? '')
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/đ/gi, 'd')
        .toUpperCase();
    paintSteps();
    paintMain(direction);
    paintSummary();
    holder.scrollIntoView({ block: 'start' });
  }

  // ── Tóm tắt bên phải ─────────────────────────────────────────
  function paintSummary() {
    const s = store.get();
    const cart = pricedCart(s);
    fill(
      summary,
      h('h2', null, 'Đơn hàng của bạn'),
      h(
        'ul',
        { class: 'summary-lines' },
        cart.items.map((l) =>
          h(
            'li',
            null,
            h('span', { class: 'thumb', 'aria-hidden': 'true' }, miniArt(l.product), h('span', { class: 'qty-badge num' }, l.qty)),
            h('div', null, h('p', { class: 'line-name' }, l.product.short), l.variant && h('p', { class: 'muted small' }, l.variant)),
            h('p', { class: 'num' }, price(l.lineVnd, s.country)),
          ),
        ),
      ),
      h('a', { class: 'link-strong small', href: '#/gio-hang' }, 'Sửa giỏ hàng'),
      promoBox(),
      totals(cart, s.country, { shippingLabel: step >= 2 ? zoneFor(s.country).options[s.shipping].label : 'Vận chuyển (chọn ở bước 2)' }),
      personalNote(cart),
    );
  }

  const serverOn = () => document.documentElement.dataset.server === 'on';

  /** Đầu bước 1: đã đăng nhập thì cho biết đơn sẽ vào tài khoản nào; chưa thì mời đăng nhập để có ưu đãi và điền sẵn thông tin. */
  function accountBanner() {
    const a = accountStore.get();
    if (a)
      return h(
        'div',
        { class: 'account-banner' },
        h('p', null, `Đang đăng nhập: ${a.fullName || a.email} (${a.tier.label}). Thông tin giao hàng đã lưu được điền sẵn.`),
        h('a', { class: 'btn btn-quiet btn-small', href: '#/tai-khoan' }, 'Tài khoản'),
      );
    if (!serverOn()) return null;
    return h(
      'div',
      { class: 'account-banner is-guest' },
      h('p', null, 'Có tài khoản? Đăng nhập để điền sẵn thông tin và nhận ưu đãi (đơn đầu giảm 5%).'),
      h('a', { class: 'btn btn-primary btn-small', href: '#/tai-khoan?tiep=thanh-toan' }, 'Đăng nhập'),
    );
  }

  // ── Bước 1: thông tin ────────────────────────────────────────
  function stepInfo() {
    const s = store.get();
    const info = s.info;
    const bind = (key) => (e) => store.actions.saveInfo({ [key]: e.target.value });
    return h(
      'form',
      {
        class: 'panel',
        novalidate: true,
        onSubmit: async (e) => {
          e.preventDefault();
          errors = validateInfo(store.get().info);
          needLogin = false;
          // Khách chưa đăng nhập dùng email đã có tài khoản: báo ngay để khỏi mất công thanh toán rồi mới bị từ chối lúc lưu đơn.
          if (!Object.keys(errors).length && !accountStore.get() && (await api.available())) {
            try {
              if ((await api.account.emailStatus(store.get().info.email)).hasAccount) {
                needLogin = true;
                errors.email = 'Email này đã có tài khoản.';
              }
            } catch {
              // không kiểm tra được thì để máy chủ quyết định lúc lưu đơn
            }
          }
          if (Object.keys(errors).length) {
            paintMain();
            main.querySelector('[aria-invalid="true"]')?.focus();
          } else goto(2);
        },
      },
      h('h2', null, 'Thông tin giao hàng'),
      accountBanner(),
      needLogin &&
        h(
          'div',
          { class: 'banner is-bad', role: 'alert' },
          icon('info', { size: 20 }),
          h(
            'p',
            null,
            'Email này đã có tài khoản nên bạn cần đăng nhập để đặt hàng. ',
            h('a', { href: '#/tai-khoan?tiep=thanh-toan' }, 'Đăng nhập'),
            ' hoặc dùng email khác.',
          ),
        ),
      textField('email', 'Email nhận xác nhận đơn', {
        value: info.email,
        error: errors.email,
        type: 'email',
        autocomplete: 'email',
        readOnly: Boolean(accountStore.get()),
        hint: accountStore.get() ? 'Đơn được lưu vào tài khoản này.' : undefined,
        onInput: bind('email'),
      }),
      h(
        'div',
        { class: 'field-row' },
        textField('fullName', 'Họ và tên', { value: info.fullName, error: errors.fullName, autocomplete: 'name', onInput: bind('fullName') }),
        textField('phone', 'Số điện thoại', {
          value: info.phone,
          error: errors.phone,
          type: 'tel',
          autocomplete: 'tel',
          inputMode: 'tel',
          onInput: bind('phone'),
        }),
      ),
      textField('address', 'Địa chỉ nhận hàng (trong nước Việt Nam)', {
        value: info.address,
        error: errors.address,
        autocomplete: 'street-address',
        onInput: bind('address'),
      }),
      h(
        'div',
        { class: 'field-row' },
        textField('city', 'Thành phố hoặc tỉnh', { value: info.city, error: errors.city, autocomplete: 'address-level2', onInput: bind('city') }),
        textField('postal', 'Mã bưu chính (nếu có)', { value: info.postal, autocomplete: 'postal-code', onInput: bind('postal') }),
      ),
      h(
        'p',
        { class: 'small muted' },
        serverOn()
          ? 'Thông tin giao hàng được lưu cùng đơn để giao hàng và tra cứu. Cửa hàng không lưu số thẻ.'
          : 'Thông tin này chỉ lưu trong trình duyệt của bạn để điền sẵn cho lần sau.',
      ),
      h(
        'div',
        { class: 'actions' },
        h('a', { class: 'btn btn-quiet', href: '#/gio-hang' }, 'Về giỏ hàng'),
        h('button', { type: 'submit', class: 'btn btn-primary btn-lg' }, 'Tiếp tục tới vận chuyển'),
      ),
    );
  }

  // ── Bước 2: vận chuyển ───────────────────────────────────────
  function stepShipping() {
    const s = store.get();
    const zone = zoneFor(s.country);
    const cart = priceLocalCart({ lines: s.cart, country: s.country, shipping: 'standard', promo: s.promo });
    return h(
      'form',
      {
        class: 'panel',
        onSubmit: (e) => {
          e.preventDefault();
          goto(3);
        },
      },
      h('h2', null, 'Cách giao hàng'),
      h('p', { class: 'muted' }, `Giao tới ${s.info.city ?? ''}${s.info.city ? ', ' : ''}Việt Nam.`),
      h(
        'div',
        { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Cách giao hàng' },
        Object.entries(zone.options).map(([id, o]) => {
          const free = id === 'standard' && cart.freeShipping;
          const cost = free ? 0 : o.vnd;
          return h(
            'label',
            { class: `choice${s.shipping === id ? ' is-on' : ''}` },
            h('input', {
              type: 'radio',
              name: 'shipping',
              value: id,
              checked: s.shipping === id,
              onChange: () => {
                store.actions.setShipping(id);
                paintMain();
                paintSummary();
              },
            }),
            h('span', { class: 'choice-main' }, h('strong', null, o.label), h('small', null, `${o.days}, dự kiến ${deliveryWindow(o)}`)),
            h('span', { class: 'choice-price num' }, cost === 0 ? 'Miễn phí' : price(cost, s.country)),
          );
        }),
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => goto(1) }, 'Quay lại'),
        h('button', { type: 'submit', class: 'btn btn-primary btn-lg' }, 'Tiếp tục tới thanh toán'),
      ),
    );
  }

  // ── Bước 3: thanh toán ───────────────────────────────────────
  function cardPanel() {
    const net = detectNetwork(pay.pan);
    const errs = errors;
    const f = (id, label, key, opts = {}) =>
      textField(id, label, {
        value: pay[key],
        error: errs[key],
        autocomplete: opts.autocomplete,
        inputMode: opts.inputMode,
        maxLength: opts.maxLength,
        onInput: (e) => {
          const next = opts.format ? opts.format(e.target.value) : e.target.value;
          e.target.value = next;
          pay[key] = next;
          if (key === 'pan') badge.textContent = detectNetwork(next).id === 'unknown' ? '' : detectNetwork(next).label;
        },
      });
    const badge = h('span', { class: 'network-badge' }, net.id === 'unknown' ? '' : net.label);
    return h(
      'div',
      { class: 'method-body' },
      f('pan', 'Số thẻ', 'pan', { autocomplete: 'cc-number', inputMode: 'numeric', maxLength: 23, format: formatPan }),
      badge,
      h(
        'div',
        { class: 'field-row' },
        f('expiry', 'Hạn (MM/YY)', 'expiry', { autocomplete: 'cc-exp', inputMode: 'numeric', maxLength: 5, format: formatExpiry }),
        f('cvc', 'CVC', 'cvc', { autocomplete: 'cc-csc', inputMode: 'numeric', maxLength: 4 }),
      ),
      f('cardname', 'Tên trên thẻ', 'name', { autocomplete: 'cc-name' }),
      demoNote(),
    );
  }

  /** Chỉ hiện khi đang trình diễn: lối tắt tới bảng chọn kịch bản thử ở Hậu trường. */
  function demoNote() {
    return h(
      'p',
      { class: 'small muted demo-note presenter-only' },
      h('button', { type: 'button', class: 'link-btn', onClick: () => backstage.open('scenario') }, 'Chọn kịch bản thử ở Hậu trường'),
    );
  }

  function methodBody() {
    if (pay.method === 'card') return cardPanel();
    if (pay.method === 'wallet') {
      return demoNote();
    }
    if (pay.method === 'paypal') return null;
    return h(
      'div',
      { class: 'method-body' },
      h('p', null, 'Mã QR hiện ra sau khi bạn đặt hàng. Quét bằng ứng dụng của bất kỳ ngân hàng nào ở Việt Nam và xác nhận chuyển khoản.'),
    );
  }

  function stepPayment() {
    if (storefront.isLive()) return stepPaymentLive();
    const s = store.get();
    const cart = pricedCart(s);
    if (!methodAvailability(pay.method, s.country).ok) pay.method = 'card';
    return h(
      'form',
      {
        class: 'panel',
        novalidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          submit();
        },
      },
      h('h2', null, 'Thanh toán'),
      pay.error && h('div', { class: 'banner is-bad', role: 'alert' }, icon('info', { size: 20 }), h('p', null, pay.error)),
      h(
        'div',
        { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Phương thức thanh toán' },
        METHOD_LIST.map((m) => {
          const a = methodAvailability(m.id, s.country);
          return h(
            'label',
            { class: `choice${pay.method === m.id ? ' is-on' : ''}${a.ok ? '' : ' is-off'}` },
            h('input', {
              type: 'radio',
              name: 'method',
              value: m.id,
              checked: pay.method === m.id,
              disabled: !a.ok || pay.busy,
              onChange: () => {
                pay.method = m.id;
                pay.error = '';
                errors = {};
                paintMain();
              },
            }),
            h('span', { class: 'choice-main' }, h('strong', null, m.name), h('small', null, a.ok ? CHECKOUT_BLURB[m.id] : a.reason)),
          );
        }),
      ),
      methodBody(),
      h(
        'p',
        { class: 'small muted' },
        'Bằng việc đặt hàng, bạn đồng ý với ',
        h('a', { href: '#/chinh-sach', target: '_blank', rel: 'noopener' }, 'chính sách đổi trả và bảo mật'),
        ' của cửa hàng.',
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', disabled: pay.busy, onClick: () => goto(2) }, 'Quay lại'),
        h('button', { type: 'submit', class: 'btn btn-primary btn-lg', disabled: pay.busy }, `Đặt hàng và thanh toán ${price(cart.totalVnd, s.country)}`),
      ),
    );
  }

  // ── Bước 3 khi bán thật: thanh toán khi nhận hàng hoặc chuyển khoản; đơn được lập ở máy chủ trước, không có bước thẻ ──
  const LIVE_NOTES = {
    bank: () =>
      `Sau khi đặt hàng bạn nhận thông tin chuyển khoản và mã QR. Đơn được giữ ${storefront.get().orderExpireHours} giờ chờ tiền; cửa hàng xác nhận khi thấy tiền về và mới giao hàng.`,
    cod: () => 'Bạn trả tiền mặt cho người giao hàng khi nhận và kiểm tra hàng. Cửa hàng có thể gọi xác nhận đơn trước khi giao.',
  };

  function stepPaymentLive() {
    const s = store.get();
    const cart = pricedCart(s);
    const info = storefront.get();
    if (!info.ready || !info.payments.length) {
      return h(
        'div',
        { class: 'panel' },
        h('h2', null, 'Cửa hàng chưa nhận đơn'),
        h('p', null, 'Cửa hàng đang hoàn tất thiết lập nên chưa mở nhận đơn qua mạng. Bạn vui lòng quay lại sau hoặc liên hệ cửa hàng để đặt hàng.'),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => goto(2) }, 'Quay lại'),
          h('a', { class: 'btn btn-primary', href: '#/lien-he' }, 'Liên hệ cửa hàng'),
        ),
      );
    }
    if (!info.payments.some((m) => m.id === pay.live)) {
      pay.live = info.payments[0].id;
      setQuoteMethod(pay.live);
      refreshQuote(s);
    }
    return h(
      'form',
      {
        class: 'panel',
        novalidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          submitLive();
        },
      },
      h('h2', null, 'Thanh toán'),
      pay.error &&
        h(
          'div',
          { class: 'banner is-bad', role: 'alert' },
          icon('info', { size: 20 }),
          h('p', null, pay.error, pay.needLogin && [' ', h('a', { href: '#/tai-khoan?tiep=thanh-toan' }, 'Đăng nhập')]),
        ),
      h(
        'div',
        { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Cách thanh toán' },
        info.payments.map((m) =>
          h(
            'label',
            { class: `choice${pay.live === m.id ? ' is-on' : ''}` },
            h('input', {
              type: 'radio',
              name: 'method',
              value: m.id,
              checked: pay.live === m.id,
              disabled: pay.busy,
              onChange: () => {
                pay.live = m.id;
                pay.error = '';
                setQuoteMethod(m.id);
                refreshQuote(store.get());
                // Cửa hàng mới mở có thể vừa được chủ điền xong thông tin sau khi trang này tải: hỏi lại khi đang hiện "chưa nhận đơn".
                if (storefront.isLive() && !storefront.get().ready) {
                  storefront.load().then(() => {
                    if (step === 3 && !pay.busy) paintMain();
                  });
                }
                paintMain();
                paintSummary();
              },
            }),
            h('span', { class: 'choice-main' }, h('strong', null, m.name), h('small', null, m.description)),
            m.feeVnd > 0 && h('span', { class: 'choice-price num' }, `+${price(m.feeVnd, s.country)}`),
          ),
        ),
      ),
      h('div', { class: 'method-body' }, h('p', null, LIVE_NOTES[pay.live]?.() ?? '')),
      h(
        'p',
        { class: 'small muted' },
        'Bằng việc đặt hàng, bạn đồng ý với ',
        h('a', { href: '#/chinh-sach/dieu-khoan', target: '_blank', rel: 'noopener' }, 'điều khoản'),
        ' và ',
        h('a', { href: '#/chinh-sach/doi-tra', target: '_blank', rel: 'noopener' }, 'chính sách đổi trả'),
        ' của cửa hàng.',
      ),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', disabled: pay.busy, onClick: () => goto(2) }, 'Quay lại'),
        h('button', { type: 'submit', class: 'btn btn-primary btn-lg', disabled: pay.busy }, `Đặt hàng ${price(cart.totalVnd, s.country)}`),
      ),
    );
  }

  /** Đặt hàng khi bán thật: máy chủ lập đơn và tính tiền, chỉ khi thành công mới xóa giỏ. Gửi lại cùng mã đơn nên không bao giờ có hai đơn. */
  async function submitLive() {
    if (pay.busy) return;
    const s = store.get();
    pay.busy = true;
    pay.error = '';
    pay.needLogin = false;
    paintMain();
    setQuoteMethod(pay.live);
    const cart = await freshQuote(s);
    const issue = cart.issues?.[0];
    if (issue) {
      pay.busy = false;
      pay.error = `${issue.name} chỉ còn ${issue.stock}. Bạn giảm số lượng trong giỏ hàng rồi thử lại nhé.`;
      paintMain();
      return;
    }
    pay.orderId ||= randomOrderId();
    try {
      const { order: saved, customer } = await api.createOrder({
        orderId: pay.orderId,
        lines: cart.items.map((l) => ({ id: l.id, variant: l.variant, qty: l.qty })),
        shipping: s.shipping,
        promo: s.promo,
        ref: api.ref(),
        customer: {
          email: accountStore.get()?.email ?? s.info.email,
          fullName: s.info.fullName,
          phone: s.info.phone,
          address: s.info.address,
          city: s.info.city,
        },
        payment: { method: pay.live },
      });
      if (!saved.items) throw new Error('Đơn này đã được lập trước đó. Hãy xem ở mục Đơn hàng.');
      store.actions.addOrder({ ...saved, country: 'VN', live: true, synced: true, account: customer });
      api.clearRef();
      api
        .products()
        .then(({ products }) => catalog.applyRemote(products))
        .catch(() => {});
      accountStore.refresh();
      store.actions.clearCart();
      resetQuote();
      step = 1;
      pay.orderId = '';
      pay.busy = false;
      location.hash = `#/don-hang/${saved.id}?moi=1`;
    } catch (error) {
      pay.busy = false;
      pay.needLogin = error.code === 'login_required';
      pay.error = LIVE_ERRORS[error.code] ?? error.message ?? 'Chưa đặt được hàng. Bạn thử lại nhé.';
      if (error.code === 'out_of_stock' || error.code === 'unavailable') pay.orderId = '';
      paintMain();
    }
  }

  async function submit() {
    if (storefront.isLive()) return submitLive();
    if (pay.busy) return;
    if (pay.method === 'card') {
      errors = validateCard({ pan: pay.pan, expiry: pay.expiry, cvc: pay.cvc, name: pay.name });
      if (Object.keys(errors).length) {
        paintMain();
        main.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
    }
    const s = store.get();
    pay.busy = true;
    pay.error = '';
    paintMain();
    // Số tiền khách trả là số máy chủ báo (có ưu đãi dành riêng); không có máy chủ thì dùng bản tính tại chỗ.
    const cart = await freshQuote(s);
    const issue = cart.issues?.[0];
    if (issue) {
      pay.busy = false;
      pay.error = `${issue.name} chỉ còn ${issue.stock}. Bạn giảm số lượng trong giỏ hàng rồi thử lại nhé.`;
      paintMain();
      return;
    }

    const result = await processPayment({
      orderId: randomOrderId(),
      method: pay.method,
      country: s.country,
      totalVnd: cart.totalVnd,
      pan: pay.method === 'wallet' ? pay.walletPan : pay.pan,
    });
    pay.busy = false;

    if (!result.ok) {
      track('failed');
      pay.error = result.message;
      paintMain();
      return;
    }
    track('paid');
    // Trừ tồn kho theo đơn vừa đặt (bản trong trình duyệt; máy chủ tự trừ ở bảng sản phẩm của nó).
    for (const l of cart.items) catalog.adjustStock(l.id, -l.qty);

    const option = zoneFor(s.country).options[s.shipping];
    const now = new Date().toISOString();
    const order = {
      id: result.ctx.orderId,
      createdAt: now,
      country: s.country,
      items: cart.items.map((l) => ({ id: l.id, variant: l.variant, qty: l.qty, name: l.product.name, priceVnd: l.product.priceVnd })),
      pricing: {
        subtotalVnd: cart.subtotalVnd,
        discountVnd: cart.discountVnd,
        personalDiscountVnd: cart.personalDiscountVnd ?? 0,
        shippingVnd: cart.shippingVnd,
        totalVnd: cart.totalVnd,
        promo: cart.promo?.code ?? null,
        personal: (cart.personal?.offers ?? []).map((o) => ({ id: o.id, label: o.label, vnd: o.vnd })),
      },
      shipping: { id: s.shipping, label: option.label, days: option.days, window: deliveryWindow(option) },
      customer: { ...s.info },
      fulfillment: 'packing',
      payment: { method: pay.method, state: result.state, ctx: JSON.parse(JSON.stringify(result.ctx)), history: [{ state: result.state, at: now }] },
      synced: false,
    };
    store.actions.addOrder(order);
    syncOrder(order, s, cart);
    store.actions.clearCart();
    resetQuote();
    step = 1;
    location.hash = `#/don-hang/${result.ctx.orderId}?moi=1`;
  }

  /** Gửi đơn lên cơ sở dữ liệu của máy chủ (nếu có). Không chặn khách: lỗi mạng chỉ để đơn ở trạng thái chưa đồng bộ. */
  async function syncOrder(order, s, cart) {
    if (!(await api.available())) return;
    const digits = String(pay.method === 'wallet' ? pay.walletPan : pay.pan).replace(/\D/g, '');
    try {
      const { order: saved, customer } = await api.createOrder({
        orderId: order.id,
        lines: cart.items.map((l) => ({ id: l.id, variant: l.variant, qty: l.qty })),
        shipping: s.shipping,
        promo: s.promo,
        ref: api.ref(),
        customer: {
          email: accountStore.get()?.email ?? s.info.email,
          fullName: s.info.fullName,
          phone: s.info.phone,
          address: s.info.address,
          city: s.info.city,
        },
        payment: {
          method: order.payment.method,
          state: order.payment.state,
          last4: ['card', 'wallet'].includes(order.payment.method) && digits.length >= 4 ? digits.slice(-4) : null,
        },
      });
      // Máy chủ là nơi quyết định số tiền; cập nhật bản trong trình duyệt cho khớp.
      store.actions.updateOrder(order.id, { synced: true, pricing: { ...order.pricing, ...saved.pricing }, account: customer });
      api.clearRef();
      api
        .products()
        .then(({ products }) => catalog.applyRemote(products))
        .catch(() => {});
      accountStore.refresh(); // hạng và tổng đã mua thay đổi sau đơn này
    } catch (error) {
      store.actions.updateOrder(order.id, { synced: false, syncError: error.message });
    }
  }

  function paintMain(direction) {
    const panel = step === 1 ? stepInfo() : step === 2 ? stepShipping() : stepPayment();
    if (direction) panel.classList.add(`enter-${direction}`);
    fill(main, panel);
  }

  paintSteps();
  paintMain();
  paintSummary();
  refreshQuote(store.get());

  // Đổi kịch bản ở Hậu trường thì thẻ trong ô nhập đổi theo.
  let scenarioId = backstage.get().scenarioId;
  const stopBackstage = backstage.subscribe((b) => {
    if (b.scenarioId === scenarioId) return;
    scenarioId = b.scenarioId;
    pay.pan = formatPan(backstage.panFor('card'));
    pay.walletPan = formatPan(backstage.panFor('wallet'));
    errors = {};
    if (step === 3 && !pay.busy) paintMain();
  });

  // Tóm tắt luôn theo giỏ hàng và mã giảm giá; riêng form chính không vẽ lại để khỏi mất con trỏ khi gõ.
  const stopStore = store.subscribe((s) => {
    if (!s.cart.length) return;
    refreshQuote(s);
    paintSummary();
  });
  const stopQuote = onQuote(() => {
    paintSummary();
    if (step === 3 && !pay.busy) paintMain();
  });
  return () => {
    stopBackstage();
    stopStore();
    stopQuote();
  };
}
