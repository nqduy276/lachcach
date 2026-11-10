// Thành phần dùng lại ở nhiều trang: ô sản phẩm, nút yêu thích, bộ chọn số lượng, thông báo nhanh.

import { CATEGORIES, categoryById } from '#shared/data/catalog.js';

import { fromHtml, h } from '../../common/dom.js';
import { artSvg } from '../art/art.js';
import { price } from '../logic/format.js';
import { store } from '../state/store.js';
import { icon } from './icons.js';
import { burstBeans, burstHearts, flyToCart } from './motion.js';
import { productPhotos, ratingLine, tilePhoto } from './product-media.js';

export const productHref = (id) => `#/san-pham/${id}`;

/** Khung hình sản phẩm: nền màu của nhóm hàng, dáng khung riêng, hình minh họa bên trong. */
export function productArt(product, { eager = false } = {}) {
  const cat = categoryById(product.category);
  const photo = productPhotos(product)[0];
  const el = h('div', { class: `art-tile${photo ? ' has-photo' : ''}`, style: { '--tint': cat.tint, '--accent': cat.color } });
  el.append(photo ? tilePhoto(product, photo, { eager }) : fromHtml(artSvg(product.art, product.name)));
  if (eager) el.dataset.eager = '';
  return el;
}

export function wishButton(productId, { small = false } = {}) {
  const button = h('button', { type: 'button', class: `wish${small ? ' wish-small' : ''}` });
  const paint = () => {
    const on = store.get().wishlist.includes(productId);
    button.classList.toggle('is-on', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Bỏ khỏi danh sách yêu thích' : 'Thêm vào danh sách yêu thích');
    button.replaceChildren(icon(on ? 'heart-fill' : 'heart', { size: small ? 20 : 24 }));
  };
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    store.actions.toggleWish(productId);
    paint();
    const on = store.get().wishlist.includes(productId);
    if (on) burstHearts(button);
    toast(on ? 'Đã thêm vào yêu thích' : 'Đã bỏ khỏi yêu thích');
  });
  paint();
  return button;
}

export function productCard(product, { onAdd } = {}) {
  const cat = categoryById(product.category);
  const country = store.get().country;
  const defaultVariant = product.variant?.options[0] ?? '';
  const soldOut = (product.stock ?? 0) <= 0;
  return h(
    'article',
    { class: 'card', dataset: { theme: product.id } },
    h(
      'a',
      { class: 'card-link', href: productHref(product.id), 'aria-label': product.name },
      productArt(product),
      soldOut
        ? h('span', { class: 'badge badge-out' }, 'Hết hàng')
        : product.badge && h('span', { class: `badge${product.badge === 'Mới' ? ' badge-new' : ''}` }, product.badge),
    ),
    wishButton(product.id, { small: true }),
    h(
      'div',
      { class: 'card-body' },
      h('p', { class: 'card-cat', style: { '--accent': cat.color } }, h('span', { class: 'dot', 'aria-hidden': 'true' }), cat.name),
      h('h3', null, h('a', { href: productHref(product.id) }, product.short)),
      product.spec && h('p', { class: 'card-spec' }, product.spec),
      ratingLine(product),
      h('p', { class: 'card-blurb' }, product.blurb),
      h('p', { class: 'card-origin' }, icon('pin', { size: 14, stroke: 1.6 }), product.origin),
      h(
        'div',
        { class: 'card-foot' },
        h('p', { class: 'price num' }, price(product.priceVnd, country)),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-small btn-add',
            disabled: soldOut,
            'aria-label': soldOut ? `${product.short} đã hết hàng` : `Thêm ${product.short} vào giỏ`,
            onClick: async (event) => {
              // Hình sản phẩm bay vào giỏ rồi mới cộng số lượng, để biểu tượng giỏ nảy lên đúng lúc hình hạ cánh.
              const tile = event.currentTarget.closest('.card')?.querySelector('.art-tile');
              await flyToCart(tile);
              burstBeans(document.querySelector('.cart-btn'));
              store.actions.addToCart(product.id, defaultVariant, 1);
              toast(`Đã thêm ${product.short}${defaultVariant ? ` (${defaultVariant})` : ''} vào giỏ`, { action: { label: 'Xem giỏ', href: '#/gio-hang' } });
              onAdd?.();
            },
          },
          icon('plus', { size: 16, stroke: 2.4 }),
          soldOut ? 'Hết hàng' : 'Thêm',
        ),
      ),
    ),
  );
}

export function qtyStepper({ qty, onChange, label = 'Số lượng', min = 1, max = 99 }) {
  const output = h('output', { class: 'num', 'aria-live': 'polite' }, qty);
  const minus = h(
    'button',
    { type: 'button', class: 'step-btn', 'aria-label': `Giảm ${label}`, disabled: qty <= min, onClick: () => onChange(qty - 1) },
    icon('minus', { size: 16, stroke: 2.4 }),
  );
  const plus = h(
    'button',
    { type: 'button', class: 'step-btn', 'aria-label': `Tăng ${label}`, disabled: qty >= max, onClick: () => onChange(qty + 1) },
    icon('plus', { size: 16, stroke: 2.4 }),
  );
  return h('div', { class: 'stepper', role: 'group', 'aria-label': label }, minus, output, plus);
}

export function categoryChips(activeId, hrefFor) {
  return CATEGORIES.map((c) =>
    h(
      'a',
      {
        class: `chip${activeId === c.id ? ' is-on' : ''}`,
        href: hrefFor(c.id),
        style: { '--accent': c.color },
        'aria-current': activeId === c.id ? 'true' : null,
      },
      h('span', { class: 'dot', 'aria-hidden': 'true' }),
      c.name,
    ),
  );
}

// ── Thông báo nhanh ────────────────────────────────────────────────
let host;
export function toast(message, { action } = {}) {
  if (!host) {
    host = h('div', { class: 'toast-host', role: 'status', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const el = h(
    'div',
    { class: 'toast' },
    icon('check', { size: 18, stroke: 2.6 }),
    h('span', null, message),
    action && h('a', { href: action.href }, action.label),
  );
  host.append(el);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/** Ô nhập có nhãn, gợi ý và thông báo lỗi (dùng ở thanh toán và tài khoản). */
export function textField(id, label, { value, error, type = 'text', autocomplete, inputMode, onInput, hint, maxLength, readOnly = false }) {
  return h(
    'div',
    { class: 'field' },
    h('label', { htmlFor: `f-${id}` }, label),
    h('input', {
      id: `f-${id}`,
      name: id,
      type,
      value: value ?? '',
      autocomplete,
      inputMode,
      maxLength,
      'aria-invalid': error ? 'true' : null,
      'aria-describedby': error ? `e-${id}` : hint ? `h-${id}` : null,
      readOnly,
      onInput,
    }),
    hint && !error && h('p', { class: 'small muted', id: `h-${id}` }, hint),
    error && h('p', { class: 'field-error', id: `e-${id}` }, error),
  );
}
