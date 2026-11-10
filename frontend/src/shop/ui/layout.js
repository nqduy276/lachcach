// Khung chung của cửa hàng: thanh thông báo, đầu trang, ngăn kéo giỏ hàng và chân trang.
// Trang khách hàng không nhắc tới chuyện kỹ thuật; phần hậu trường chỉ mở khi người trình bày chủ động gọi
// (nút "Hậu trường" ở chân trang hoặc phím Alt + Shift + H).

import { lineKey, zoneFor } from '#shared/commerce/pricing.js';
import { categoryById, STORE } from '#shared/data/catalog.js';
import { LIVE_METHODS, METHOD_LIST } from '#shared/data/methods.js';

import { markSvg, wordmarkSvg } from '../../common/brand.js';
import { fill, fromHtml, h } from '../../common/dom.js';
import { artSvg } from '../art/art.js';
import { price } from '../logic/format.js';
import { accountStore } from '../state/account.js';
import { backstage } from '../state/backstage-state.js';
import { priceLocalCart, products } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { mountBackstage } from './backstage.js';
import { qtyStepper } from './components.js';
import { icon } from './icons.js';
import { photoUrl, productPhotos } from './product-media.js';

// ── Logo: hạt cà phê mang nửa chiếc lá, chữ Lách Tách ──────────────
export function logo() {
  const mark = h('span', { class: 'logo-mark' });
  mark.innerHTML = markSvg({ size: 44 });
  const word = h('span', { class: 'logo-word' });
  word.innerHTML = wordmarkSvg({ height: 27, title: '' });
  return h('a', { class: 'logo', href: '#/', 'aria-label': `${STORE.name}, về trang chủ` }, mark, word);
}

// ── Thanh trên cùng ───────────────────────────────────────────────
function topbar() {
  const note = h('p', { class: 'topbar-note' });
  const paint = () => {
    const { country } = store.get();
    note.textContent = `Rang xay và sao tay theo mẻ nhỏ, giao trong ${STORE.freshHours} giờ. Miễn phí giao từ ${price(zoneFor(country).freeFromVnd, country)}.`;
  };
  paint();
  store.subscribe(paint);
  return h(
    'div',
    { class: 'topbar' },
    h('div', { class: 'wrap topbar-row' }, note, h('p', { class: 'country-picker' }, icon('truck', { size: 16 }), h('span', null, 'Giao hàng toàn quốc'))),
  );
}

// ── Tìm kiếm có gợi ý ─────────────────────────────────────────────
function searchBox() {
  const input = h('input', {
    type: 'search',
    id: 'q',
    name: 'q',
    placeholder: 'Tìm cà phê, trà, phin…',
    autocomplete: 'off',
    'aria-label': 'Tìm sản phẩm',
    role: 'combobox',
    'aria-expanded': 'false',
    'aria-controls': 'suggest',
  });
  const list = h('ul', { class: 'suggest', id: 'suggest', role: 'listbox', hidden: true });
  const form = h(
    'form',
    {
      class: 'search',
      role: 'search',
      onSubmit: (e) => {
        e.preventDefault();
        go(input.value);
      },
    },
    icon('search', { size: 18 }),
    input,
    list,
  );

  function go(q) {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    location.hash = q.trim() ? `#/cua-hang?q=${encodeURIComponent(q.trim())}` : '#/cua-hang';
  }

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    const hits = q
      ? products()
          .filter((p) => `${p.name} ${p.origin}`.toLowerCase().includes(q))
          .slice(0, 5)
      : [];
    list.replaceChildren(
      ...hits.map((p) =>
        h(
          'li',
          { role: 'option' },
          h(
            'a',
            {
              href: `#/san-pham/${p.id}`,
              onClick: () => {
                list.hidden = true;
                input.value = '';
              },
            },
            p.short,
            h('small', null, price(p.priceVnd, store.get().country)),
          ),
        ),
      ),
    );
    list.hidden = hits.length === 0;
    input.setAttribute('aria-expanded', String(!list.hidden));
  });
  input.addEventListener('blur', () =>
    setTimeout(() => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }, 160),
  );
  return form;
}

// ── Ngăn kéo giỏ hàng ─────────────────────────────────────────────
const drawer = h('dialog', { class: 'drawer', 'aria-label': 'Giỏ hàng' });
const drawerBody = h('div', { class: 'drawer-body' });
drawer.append(drawerBody);
drawer.addEventListener('click', (e) => {
  if (e.target === drawer) drawer.close();
});

function paintDrawer() {
  const s = store.get();
  const cart = priceLocalCart({ lines: s.cart, country: s.country, shipping: s.shipping, promo: s.promo });
  const progress = Math.min(100, Math.round(((cart.freeShipFromVnd - cart.freeShipRemainingVnd) / cart.freeShipFromVnd) * 100));

  fill(
    drawerBody,
    h(
      'header',
      { class: 'drawer-head' },
      h('h2', null, 'Giỏ hàng ', h('span', { class: 'muted num' }, `(${cart.count})`)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Đóng giỏ hàng', onClick: () => drawer.close() }, icon('close')),
    ),
    cart.items.length
      ? [
          h(
            'div',
            { class: 'ship-progress' },
            h(
              'p',
              null,
              cart.freeShipRemainingVnd > 0
                ? ['Thêm ', h('strong', { class: 'num' }, price(cart.freeShipRemainingVnd, s.country)), ' để được miễn phí giao tiêu chuẩn']
                : 'Đơn của bạn được miễn phí giao tiêu chuẩn',
            ),
            h(
              'div',
              {
                class: 'bar',
                role: 'progressbar',
                'aria-valuenow': progress,
                'aria-valuemin': 0,
                'aria-valuemax': 100,
                'aria-label': 'Tiến độ tới miễn phí vận chuyển',
              },
              h('span', { style: { width: `${progress}%` } }),
            ),
          ),
          h(
            'ul',
            { class: 'drawer-lines' },
            cart.items.map((l) => cartLineCompact(l, s.country)),
          ),
          h(
            'footer',
            { class: 'drawer-foot' },
            h('p', { class: 'row' }, h('span', null, 'Tạm tính'), h('strong', { class: 'num' }, price(cart.subtotalVnd, s.country))),
            h('p', { class: 'muted small' }, 'Phí giao hàng và mã giảm giá được tính ở bước thanh toán.'),
            h('a', { class: 'btn btn-primary btn-block', href: '#/thanh-toan', onClick: () => drawer.close() }, 'Thanh toán'),
            h('a', { class: 'btn btn-quiet btn-block', href: '#/gio-hang', onClick: () => drawer.close() }, 'Xem giỏ hàng'),
          ),
        ]
      : h(
          'div',
          { class: 'drawer-empty' },
          icon('bag', { size: 44, stroke: 1.4 }),
          h('p', null, 'Giỏ hàng đang trống.'),
          h('a', { class: 'btn btn-primary', href: '#/cua-hang', onClick: () => drawer.close() }, 'Xem cửa hàng'),
        ),
  );
}

function cartLineCompact(l, country) {
  const key = lineKey(l.id, l.variant);
  return h(
    'li',
    { class: 'drawer-line' },
    h('a', { class: 'thumb', href: `#/san-pham/${l.id}`, onClick: () => drawer.close(), 'aria-hidden': 'true', tabIndex: -1 }, miniArt(l.product)),
    h(
      'div',
      null,
      h('a', { class: 'line-name', href: `#/san-pham/${l.id}`, onClick: () => drawer.close() }, l.product.short),
      l.variant && h('p', { class: 'muted small' }, l.variant),
      h(
        'div',
        { class: 'line-row' },
        qtyStepper({ qty: l.qty, label: l.product.short, onChange: (q) => store.actions.setQty(key, q) }),
        h('strong', { class: 'num' }, price(l.lineVnd, country)),
      ),
    ),
    h(
      'button',
      { type: 'button', class: 'icon-btn', 'aria-label': `Xóa ${l.product.short}`, onClick: () => store.actions.removeLine(key) },
      icon('trash', { size: 18 }),
    ),
  );
}

export function miniArt(product) {
  const cat = categoryById(product.category);
  const el = h('span', { class: 'mini-art', style: { '--tint': cat.tint } });
  const photo = productPhotos(product)[0];
  if (photo) el.append(h('img', { class: 'mini-photo', src: photoUrl(photo.src), alt: '', width: 56, height: 56, loading: 'lazy', decoding: 'async' }));
  else el.append(fromHtml(artSvg(product.art, '')));
  return el;
}

export function openDrawer() {
  paintDrawer();
  if (!drawer.open) drawer.showModal();
}

// ── Đầu trang ─────────────────────────────────────────────────────
const NAV = [
  ['Cà phê', '#/cua-hang?cat=ca-phe', 'bean'],
  ['Trà', '#/cua-hang?cat=tra', 'leaf'],
  ['Dụng cụ pha', '#/cua-hang?cat=dung-cu', 'phin'],
  ['Hộp quà', '#/cua-hang?cat=qua', 'gift'],
  ['Tìm gu của bạn', '#/chon-gu', 'sparkle'],
  ['Câu chuyện', '#/gioi-thieu', null],
];

function header() {
  const cartCount = h('span', { class: 'count num', 'aria-hidden': 'true' });
  const wishCount = h('span', { class: 'count num', 'aria-hidden': 'true' });
  const cartBtn = h(
    'button',
    { type: 'button', class: 'icon-btn cart-btn', 'aria-label': 'Mở giỏ hàng', onClick: openDrawer },
    icon('bag', { size: 24 }),
    cartCount,
  );
  const wishLink = h('a', { class: 'icon-btn', href: '#/yeu-thich', 'aria-label': 'Danh sách yêu thích' }, icon('heart', { size: 24 }), wishCount);
  const ordersLink = h('a', { class: 'icon-btn orders-link', href: '#/don-hang', 'aria-label': 'Đơn hàng của tôi' }, icon('box', { size: 24 }));
  // Nút tài khoản chỉ hiện khi có máy chủ (xem main.js); đã đăng nhập thì có chấm xanh và tên trong nhãn đọc màn hình.
  const accountLink = h(
    'a',
    { class: 'icon-btn account-link', href: '#/tai-khoan', 'aria-label': 'Đăng nhập hoặc tạo tài khoản' },
    icon('user', { size: 24 }),
    h('span', { class: 'account-dot', 'aria-hidden': 'true', hidden: true }),
  );
  accountStore.subscribe((a) => {
    accountLink.setAttribute('aria-label', a ? `Tài khoản của ${a.fullName || a.email}` : 'Đăng nhập hoặc tạo tài khoản');
    accountLink.querySelector('.account-dot').hidden = !a;
  });
  const searchToggle = h(
    'button',
    {
      type: 'button',
      class: 'icon-btn search-toggle',
      'aria-label': 'Mở ô tìm kiếm',
      'aria-expanded': 'false',
      onClick: () => {
        const open = headerEl.classList.toggle('search-open');
        searchToggle.setAttribute('aria-expanded', String(open));
        if (open) headerEl.querySelector('#q')?.focus();
      },
    },
    icon('search', { size: 24 }),
  );

  let last = 0;
  const paint = () => {
    const s = store.get();
    const n = s.cart.reduce((sum, l) => sum + l.qty, 0);
    cartCount.textContent = n;
    cartCount.hidden = n === 0;
    cartBtn.setAttribute('aria-label', `Mở giỏ hàng, ${n} sản phẩm`);
    if (n > last) {
      cartBtn.classList.remove('bump');
      void cartBtn.offsetWidth;
      cartBtn.classList.add('bump');
    }
    last = n;
    wishCount.textContent = s.wishlist.length;
    wishCount.hidden = s.wishlist.length === 0;
    if (drawer.open) paintDrawer();
  };
  paint();
  store.subscribe(paint);

  const navLinks = NAV.map(([label, href, ic]) => h('a', { href }, ic && icon(ic, { size: 18 }), label));
  const markActive = () => {
    const here = location.hash || '#/';
    for (const a of navLinks) {
      const target = a.getAttribute('href');
      const on = here === target || (target.includes('?') ? false : here.startsWith(target));
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  };
  markActive();
  addEventListener('hashchange', markActive);

  const headerEl = h(
    'header',
    { class: 'site-header' },
    h(
      'div',
      { class: 'wrap header-row' },
      logo(),
      h('nav', { class: 'main-nav', 'aria-label': 'Chính' }, navLinks),
      searchBox(),
      h('div', { class: 'header-actions' }, searchToggle, accountLink, ordersLink, wishLink, cartBtn),
    ),
  );
  return headerEl;
}

// ── Chân trang ────────────────────────────────────────────────────
const link = (label, href) => h('li', null, h('a', { href }, label));
const social = (profile) =>
  [
    ['Zalo', profile.zalo],
    ['Facebook', profile.facebook],
    ['Instagram', profile.instagram],
    ['TikTok', profile.tiktok],
  ].filter(([, url]) => url);

function footer() {
  const el = h('footer', { class: 'site-footer' });
  const paint = () => {
    const { profile, payments, mode } = storefront.get();
    const live = mode === 'live';
    const methods = live ? payments.map((m) => LIVE_METHODS[m.id]?.short ?? m.name) : METHOD_LIST.map((m) => m.name.split(' (')[0]);
    const contact = [
      profile.address,
      profile.phone && `Điện thoại: ${profile.phone}`,
      profile.email && `Email: ${profile.email}`,
      profile.hours && `Giờ làm việc: ${profile.hours}`,
    ].filter(Boolean);
    el.replaceChildren(
      h(
        'div',
        { class: 'wrap footer-grid' },
        h(
          'div',
          { class: 'footer-brand' },
          logo(),
          h('p', null, STORE.pitch),
          contact.length > 0 &&
            h(
              'ul',
              { class: 'footer-contact' },
              contact.map((t) => h('li', null, t)),
            ),
          social(profile).length > 0 &&
            h(
              'p',
              { class: 'footer-social' },
              social(profile).map(([label, url]) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label)),
            ),
        ),
        h(
          'nav',
          { 'aria-label': 'Mua sắm' },
          h('h2', null, 'Mua sắm'),
          h(
            'ul',
            null,
            NAV.slice(0, 5).map(([label, href]) => link(label, href)),
          ),
        ),
        h(
          'nav',
          { 'aria-label': 'Hỗ trợ' },
          h('h2', null, 'Hỗ trợ'),
          h(
            'ul',
            null,
            link('Thanh toán và giao hàng', '#/thanh-toan-giao-hang'),
            link('Tra cứu đơn hàng', '#/don-hang'),
            link('Liên hệ', '#/lien-he'),
            link('Câu chuyện Lách Tách', '#/gioi-thieu'),
            link('Đổi trả và hoàn tiền', '#/chinh-sach/doi-tra'),
            link('Bảo mật thông tin', '#/chinh-sach/bao-mat'),
            link('Điều khoản mua hàng', '#/chinh-sach/dieu-khoan'),
          ),
        ),
        h(
          'div',
          null,
          h('h2', null, 'Thanh toán'),
          h(
            'ul',
            { class: 'pay-chips' },
            methods.map((m) => h('li', null, m)),
          ),
        ),
      ),
      h(
        'div',
        { class: 'wrap footer-base' },
        h(
          'p',
          null,
          `© ${new Date().getFullYear()} ${profile.legalName || STORE.name}.${profile.taxId ? ` Mã số thuế ${profile.taxId}.` : ''}${profile.businessLicense ? ` ${profile.businessLicense}.` : ''}${profile.notifiedMoit ? ' Đã thông báo Bộ Công Thương.' : ''}`,
        ),
        !live && h('button', { type: 'button', class: 'footer-quiet', onClick: () => backstage.open() }, 'Hậu trường'),
      ),
    );
  };
  paint();
  storefront.subscribe(paint);
  return el;
}

export function mountChrome(app, main) {
  app.append(h('a', { class: 'skip-link', href: '#main' }, 'Bỏ qua điều hướng'), topbar(), header(), main, footer(), drawer);
  mountBackstage(app);
  drawer.addEventListener('click', (e) => {
    if (e.target.closest?.('a[href^="#"]')) drawer.close();
  });
  // Phím tắt dành cho người trình bày.
  addEventListener('keydown', (e) => {
    // Cửa hàng bán thật không có Hậu trường: đó là bảng điều khiển của buổi trình diễn thanh toán mô phỏng.
    if (e.altKey && e.shiftKey && e.code === 'KeyH' && !storefront.isLive()) {
      e.preventDefault();
      backstage.toggle();
    }
  });
}
