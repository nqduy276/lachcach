import { lineKey, PROMOS } from '#shared/commerce/pricing.js';

import { h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { onQuote, pricedCart, refreshQuote } from '../logic/live-pricing.js';
import { store } from '../state/store.js';
import { qtyStepper, toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { miniArt } from '../ui/layout.js';

export const title = 'Giỏ hàng';

/** Ô nhập mã giảm giá, dùng ở giỏ hàng và bước thanh toán. */
export function promoBox() {
  const input = h('input', {
    id: 'promo',
    name: 'promo',
    placeholder: 'Nhập mã giảm giá',
    autocomplete: 'off',
    value: store.get().promo,
    'aria-describedby': 'promo-msg',
  });
  const msg = h('p', { id: 'promo-msg', class: 'small', role: 'status' });
  const paint = () => {
    const code = PROMOS[store.get().promo.trim().toUpperCase()];
    msg.textContent = code ? `Đã áp dụng: ${code.label}` : store.get().promo ? 'Mã không đúng hoặc đã hết hạn.' : 'Nhập mã nếu bạn có.';
    msg.className = `small ${code ? 'ok' : store.get().promo ? 'err' : 'muted'}`;
  };
  paint();
  return h(
    'form',
    {
      class: 'promo',
      onSubmit: (e) => {
        e.preventDefault();
        store.actions.setPromo(input.value.trim());
        paint();
        if (PROMOS[input.value.trim().toUpperCase()]) toast('Đã áp dụng mã giảm giá');
      },
    },
    h('label', { htmlFor: 'promo' }, 'Mã giảm giá'),
    h('div', { class: 'promo-row' }, input, h('button', { class: 'btn btn-quiet', type: 'submit' }, 'Áp dụng')),
    msg,
  );
}

/** Khối tổng tiền dùng lại ở giỏ hàng và thanh toán. */
export function totals(cart, country, { shippingLabel } = {}) {
  return h(
    'dl',
    { class: 'totals' },
    h('div', null, h('dt', null, 'Tạm tính'), h('dd', { class: 'num' }, price(cart.subtotalVnd, country))),
    cart.discountVnd > 0 &&
      cart.promo &&
      h('div', { class: 'is-discount' }, h('dt', null, `Giảm giá (${cart.promo.code})`), h('dd', { class: 'num' }, `−${price(cart.discountVnd, country)}`)),
    ...(cart.personal?.offers ?? []).map((o) =>
      h('div', { class: 'is-discount' }, h('dt', null, o.label), h('dd', { class: 'num' }, `−${price(o.vnd, country)}`)),
    ),
    h(
      'div',
      null,
      h('dt', null, shippingLabel ?? 'Vận chuyển'),
      h('dd', { class: 'num' }, cart.shippingVnd === 0 ? (cart.items.length ? 'Miễn phí' : '') : price(cart.shippingVnd, country)),
    ),
    cart.paymentFeeVnd > 0 && h('div', null, h('dt', null, 'Phí thu hộ (COD)'), h('dd', { class: 'num' }, price(cart.paymentFeeVnd, country))),
    h('div', { class: 'is-total' }, h('dt', null, 'Tổng cộng'), h('dd', { class: 'num' }, price(cart.totalVnd, country))),
  );
}

/** Giải thích ưu đãi dành riêng: vì sao khách nhận, hạng hiện tại và còn bao xa tới hạng kế tiếp. Không hiện nếu không có gì để nói. */
export function personalNote(cart) {
  const p = cart.personal;
  if (!p) return null;
  // Chưa đăng nhập: không có ưu đãi cá nhân, mời đăng nhập hoặc tạo tài khoản
  if (!p.loggedIn) {
    const i = p.invite;
    if (!i) return null;
    const here = /^#\/([a-z-]+)/.exec(location.hash)?.[1] ?? 'gio-hang';
    return h(
      'div',
      { class: 'personal-invite' },
      h('p', null, h('strong', null, 'Đăng nhập để được giảm thêm')),
      h(
        'p',
        null,
        `Đơn đầu tiên giảm ${Math.round(i.welcomeRate * 100)}% (tối đa ${price(i.welcomeCapVnd, 'VN')}); ${i.tiers.map((t) => `${t.label} giảm ${Math.round(t.rate * 100)}%`).join(', ')}; bạn bè giới thiệu giảm ${price(i.referralVnd, 'VN')}.`,
      ),
      h(
        'div',
        { class: 'actions' },
        h('a', { class: 'btn btn-primary btn-small', href: `#/tai-khoan?tiep=${here}` }, 'Đăng nhập'),
        h('a', { class: 'btn btn-quiet btn-small', href: `#/tai-khoan?dang-ky=1&tiep=${here}` }, 'Tạo tài khoản'),
      ),
    );
  }
  const reasons = [...p.offers.map((o) => o.reason), ...p.notes];
  const next = p.next ? `Mua thêm ${price(p.next.remainingVnd, 'VN')} để lên ${p.next.label}, giảm ${Math.round(p.next.rate * 100)}% mỗi đơn.` : '';
  if (!reasons.length && !next) return null;
  return h(
    'details',
    { class: 'personal-note' },
    h('summary', null, p.offers.length ? 'Vì sao bạn nhận ưu đãi này?' : 'Ưu đãi thành viên'),
    reasons.length > 0 &&
      h(
        'ul',
        null,
        reasons.map((r) => h('li', null, r)),
      ),
    next && h('p', { class: 'small' }, next),
    h('p', { class: 'small muted' }, `Hạng hiện tại: ${p.tier.label}.`),
  );
}

export function mount(root) {
  const holder = h('section', { class: 'wrap cart-page' });
  root.append(holder);

  function paint() {
    const s = store.get();
    const cart = pricedCart(s);

    if (!cart.items.length) {
      holder.replaceChildren(
        h(
          'div',
          { class: 'empty-state' },
          icon('bag', { size: 56, stroke: 1.3 }),
          h('h1', null, 'Giỏ hàng đang trống'),
          h('p', null, 'Chọn vài món trà, cà phê hay lụa để bắt đầu.'),
          h('a', { class: 'btn btn-primary btn-lg', href: '#/cua-hang' }, 'Xem cửa hàng'),
        ),
      );
      return;
    }

    holder.replaceChildren(
      h('h1', null, 'Giỏ hàng'),
      h(
        'div',
        { class: 'cart-grid' },
        h(
          'ul',
          { class: 'cart-lines' },
          cart.items.map((l) => {
            const key = lineKey(l.id, l.variant);
            return h(
              'li',
              { class: 'cart-line' },
              h('a', { class: 'thumb', href: `#/san-pham/${l.id}`, tabIndex: -1, 'aria-hidden': 'true' }, miniArt(l.product)),
              h(
                'div',
                { class: 'line-info' },
                h('a', { class: 'line-name', href: `#/san-pham/${l.id}` }, l.product.name),
                l.variant && h('p', { class: 'muted small' }, `${l.product.variant.label}: ${l.variant}`),
                h('p', { class: 'muted small num' }, `${price(l.product.priceVnd, s.country)} mỗi món`),
              ),
              qtyStepper({ qty: l.qty, label: l.product.short, onChange: (q) => store.actions.setQty(key, q) }),
              h('p', { class: 'line-total num' }, price(l.lineVnd, s.country)),
              h(
                'button',
                { type: 'button', class: 'icon-btn', 'aria-label': `Xóa ${l.product.short}`, onClick: () => store.actions.removeLine(key) },
                icon('trash', { size: 20 }),
              ),
            );
          }),
        ),
        h(
          'aside',
          { class: 'summary' },
          h('h2', null, 'Tóm tắt đơn hàng'),
          promoBox(),
          totals(cart, s.country, { shippingLabel: 'Vận chuyển (tiêu chuẩn)' }),
          personalNote(cart),
          cart.freeShipRemainingVnd > 0 &&
            h('p', { class: 'muted small' }, `Thêm ${price(cart.freeShipRemainingVnd, s.country)} để được miễn phí giao tiêu chuẩn.`),
          h('a', { class: 'btn btn-primary btn-lg btn-block', href: '#/thanh-toan' }, 'Tiến hành thanh toán'),
          h('a', { class: 'btn btn-quiet btn-block', href: '#/cua-hang' }, 'Tiếp tục mua sắm'),
        ),
      ),
    );
  }

  paint();
  refreshQuote(store.get());
  const stopStore = store.subscribe((s) => {
    refreshQuote(s);
    paint();
  });
  const stopQuote = onQuote(paint);
  return () => {
    stopStore();
    stopQuote();
  };
}
