import { rankByTaste } from '#shared/commerce/recommend.js';
import { categoryById, STORE } from '#shared/data/catalog.js';
import { BREWS } from '#shared/data/taste.js';

import { fromHtml, h } from '../../common/dom.js';
import { artSvg } from '../art/art.js';
import { coffeeBranch, stampSeal, teaSprig } from '../art/flora.js';
import { productById, products } from '../state/catalog-store.js';
import { productArt, productCard, toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { figure, PHOTOS } from '../ui/photos.js';

const dayMonth = (sep) => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}${sep}${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Đầu mục: dòng dẫn nhỏ, tiêu đề (từ trong <em> được nhấn màu lá), mô tả. */
const head = (eyebrow, title, lead) =>
  h('header', { class: 'section-head' }, eyebrow && h('p', { class: 'eyebrow' }, eyebrow), h('h2', null, ...title), lead && h('p', null, lead));

// ── Hero chia hai vùng: Cà phê (tờ giấy kraft) và Trà (tờ giấy lá) gặp nhau ở đường rãnh của hạt cà phê ──
// Nửa Trà được cắt bằng mặt nạ có đường cong chữ S; con trỏ lệch về phía nào thì nửa đó nở rộng ra một chút.
const BEAN_SPOTS = [
  [5, 16, 30],
  [12, 74, 22],
  [34, 10, 24],
  [40, 84, 26],
];
const LEAF_SPOTS = [
  [62, 12, 30],
  [88, 70, 22],
  [70, 86, 24],
  [94, 18, 26],
];

function particles(kind, spots) {
  return h(
    'div',
    { class: 'hero-pts', 'aria-hidden': 'true' },
    spots.map(([x, y, size], i) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('viewBox', '0 0 24 24');
      el.setAttribute('class', `hero-pt hero-pt-${kind}`);
      el.setAttribute('style', `--x:${x}%;--y:${y}%;--s:${size}px;--r:${(i * 47) % 360}deg;--d:${9 + (i % 4) * 2.5}s;--dl:${-i * 1.7}s`);
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#bd-${kind}`);
      el.append(use);
      return el;
    }),
  );
}

function heroArt(id, cls) {
  const product = productById(id);
  const link = h('a', { class: `hero-art ${cls}`, href: `#/san-pham/${id}`, 'aria-label': product.name });
  link.append(fromHtml(artSvg(product.art, '', { floor: false })));
  return link;
}

const CROP = `<svg class="hero-crop" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="12" cy="12" r="5.600"/><path d="M12 1v22M1 12h22"/></g></svg>`;

function hero() {
  const dateText = dayMonth('.');
  const hat = h(
    'div',
    { class: 'hero-layer hero-hat' },
    particles('bean', BEAN_SPOTS),
    h('div', { class: 'hs hs-branch hs-coffee', style: { '--k': '-12px' } }, fromHtml(coffeeBranch())),
    h(
      'div',
      { class: 'hero-pane' },
      h(
        'div',
        { class: 'hero-text' },
        h('p', { class: 'hero-word', 'aria-hidden': 'true' }, 'Cà phê'),
        h('p', { class: 'hero-sub' }, 'Cà phê Robusta và Arabica, rang mộc theo mẻ nhỏ. Mỗi gói in rõ ngày rang.'),
        h('a', { class: 'btn btn-primary btn-lg btn-magnetic', href: '#/cua-hang?cat=ca-phe' }, 'Chọn cà phê', icon('arrow', { size: 18 })),
      ),
      heroArt('ca-phe-robusta', 'hs hs-bag'),
    ),
  );
  const la = h(
    'div',
    { class: 'hero-layer hero-la' },
    particles('leaf', LEAF_SPOTS),
    h('div', { class: 'hs hs-branch hs-tea', style: { '--k': '14px' } }, fromHtml(teaSprig())),
    h(
      'div',
      { class: 'hero-pane' },
      heroArt('tra-o-long', 'hs hs-tin'),
      h(
        'div',
        { class: 'hero-text' },
        h('p', { class: 'hero-word', 'aria-hidden': 'true' }, 'Trà'),
        h('p', { class: 'hero-sub' }, 'Ô long, shan tuyết, trà xanh. Sao tay, đóng hộp kín, giao tươi trong 48 giờ.'),
        h('a', { class: 'btn btn-primary btn-lg btn-magnetic', href: '#/cua-hang?cat=tra' }, 'Chọn trà', icon('arrow', { size: 18 })),
      ),
    ),
  );

  const el = h(
    'section',
    { class: 'hero', 'aria-labelledby': 'hero-title' },
    hat,
    la,
    h('div', { class: 'hero-seam', 'aria-hidden': 'true' }),
    h('div', { class: 'hs hs-stamp', style: { '--k': '-22px' } }, fromHtml(stampSeal(dateText))),
    h(
      'div',
      { class: 'hero-head' },
      h('p', { class: 'eyebrow' }, 'Rang xay và sao tay theo mẻ nhỏ'),
      h('h1', { id: 'hero-title' }, 'Từ tiếng ', h('em', null, 'lách tách'), ' đầu tiên đến ngụm cuối cùng.'),
    ),
    ...['tl', 'tr', 'bl', 'br'].map((c) => h('span', { class: `hero-mark m-${c}` }, fromHtml(CROP))),
  );

  const side = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const stacked = r.width < 860;
    const on = stacked ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
    el.dataset.side = on < 0.5 ? 'hat' : 'la';
  };
  el.addEventListener('pointermove', side, { passive: true });
  el.addEventListener('pointerleave', () => delete el.dataset.side);
  return el;
}

// ── Dải cam kết ───────────────────────────────────────────────────
function promise() {
  const items = [
    ['flame', `Ngày rang ${dayMonth('/')}`, 'In rõ trên từng gói'],
    ['truck', `Giao trong ${STORE.freshHours} giờ`, 'Giao toàn quốc, miễn phí từ 400.000 ₫'],
    ['return', 'Đổi trả 14 ngày', 'Với hàng lỗi do sản xuất hoặc vận chuyển'],
  ];
  return h(
    'section',
    { class: 'promise', 'aria-label': 'Cam kết của Lách Tách' },
    h(
      'ul',
      { class: 'wrap promise-row' },
      items.map(([ic, title, text]) => h('li', { class: 'ic-host' }, icon(ic, { size: 32 }), h('p', null, h('strong', null, title), h('span', null, text)))),
    ),
  );
}

// ── Dải chữ chạy ──────────────────────────────────────────────────
const TICKER = [
  'Ngày rang, ngày sao in trên từng gói',
  'Giao tươi trong 48 giờ',
  'Cà phê Đà Lạt và Buôn Ma Thuột',
  'Trà shan tuyết Hà Giang',
  'Giao hàng toàn quốc',
  'Trả bằng thẻ, PayPal, Apple Pay, VietQR',
];

function ticker() {
  const run = TICKER.flatMap((text, i) => [h('span', { class: 'tk-item' }, text), icon(i % 2 ? 'leaf' : 'bean', { size: 18 })]);
  const track = (hidden) =>
    h(
      'div',
      { class: 'tk-track', 'aria-hidden': hidden ? 'true' : null },
      run.map((n) => n.cloneNode(true)),
    );
  return h('div', { class: 'ticker', role: 'group', 'aria-label': 'Điểm nổi bật của Lách Tách' }, h('div', { class: 'tk-belt' }, track(false), track(true)));
}

// ── Chọn nhanh theo gu ────────────────────────────────────────────
const QUICK = [
  { id: 'dam', label: 'Đậm đà', note: 'Đắng sâu, hậu ngọt', prefs: { body: 5, edge: 1 }, icon: 'flame' },
  { id: 'thanh', label: 'Thanh nhẹ', note: 'Thơm hoa, dịu êm', prefs: { body: 2, aroma: 5 }, icon: 'la-tuoi' },
  { id: 'ngot', label: 'Ngọt hậu', note: 'Mật ong, caramel', prefs: { sweet: 5 }, icon: 'mat' },
];

function quickPick() {
  const results = h('div', { class: 'grid quick-grid', 'aria-live': 'polite' });
  const buttons = QUICK.map((q) =>
    h(
      'button',
      { type: 'button', class: 'taste-pill ic-host', 'aria-pressed': 'false', onClick: () => choose(q) },
      h('span', { class: 'pill-ic' }, icon(q.icon, { size: 30 })),
      h('span', null, h('strong', null, q.label), h('small', null, q.note)),
    ),
  );

  function choose(q) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(QUICK[i] === q)));
    const picks = rankByTaste(products(), q.prefs).slice(0, 4);
    results.replaceChildren(...picks.map(({ product }) => productCard(product)));
    results.classList.remove('pop-in');
    void results.offsetWidth;
    results.classList.add('pop-in');
  }
  choose(QUICK[0]);

  return h(
    'section',
    { class: 'wrap section' },
    h(
      'header',
      { class: 'section-head row' },
      h('div', null, h('p', { class: 'eyebrow' }, 'Chọn nhanh'), h('h2', null, 'Hôm nay bạn muốn uống vị ', h('em', null, 'gì'), '?')),
      h('a', { class: 'link-strong', href: '#/chon-gu' }, 'Làm bài chọn gu đầy đủ', icon('arrow', { size: 16 })),
    ),
    h('div', { class: 'taste-pills', role: 'group', 'aria-label': 'Chọn gu' }, buttons),
    results,
  );
}

// ── Nhóm hàng ─────────────────────────────────────────────────────
function categories() {
  const cats = ['ca-phe', 'tra', 'dung-cu', 'qua'].map(categoryById);
  return h(
    'section',
    { class: 'wrap section' },
    head('Bốn ngăn kệ', ['Chọn theo ', h('em', null, 'nhóm hàng')]),
    h(
      'ul',
      { class: 'cat-grid' },
      cats.map((c, i) => {
        const sample = products().find((p) => p.category === c.id);
        if (!sample) return null;
        const tile = h('div', { class: 'art-tile', style: { '--tint': c.tint, '--accent': c.color } });
        tile.append(fromHtml(artSvg(sample.art, '')));
        return h(
          'li',
          null,
          h(
            'a',
            { class: 'cat-tile', href: `#/cua-hang?cat=${c.id}`, style: { '--accent': c.color }, dataset: { theme: sample.id } },
            tile,
            h('span', { class: 'cat-no num' }, `Nº ${String(i + 1).padStart(2, '0')}`),
            h('span', { class: 'cat-name' }, c.name),
            h('span', { class: 'cat-blurb' }, c.blurb),
          ),
        );
      }),
    ),
  );
}

function featured() {
  const picks = products()
    .filter((p) => p.featured)
    .slice(0, 4);
  return h(
    'section',
    { class: 'wrap section' },
    h(
      'header',
      { class: 'section-head row' },
      h('div', null, h('p', { class: 'eyebrow' }, 'Mẻ tuần này'), h('h2', null, 'Được chọn ', h('em', null, 'nhiều'))),
      h('a', { class: 'link-strong', href: '#/cua-hang' }, 'Xem tất cả sản phẩm', icon('arrow', { size: 16 })),
    ),
    h(
      'div',
      { class: 'grid' },
      picks.map((p) => productCard(p)),
    ),
  );
}

// ── Từ vườn: ảnh thật của hai vùng nguyên liệu ───────────────────
function terroir() {
  return h(
    'section',
    { class: 'wrap section' },
    head('Từ vườn', ['Hai vùng đất, ', h('em', null, 'một tách')]),
    h(
      'div',
      { class: 'terroir-grid' },
      figure(PHOTOS.doiChe, { caption: 'Trà: đồi chè Thái Nguyên', className: 'is-wide' }),
      figure(PHOTOS.caPhe, { caption: 'Cà phê: cao nguyên Tây Nguyên' }),
      figure(PHOTOS.laTra, { caption: 'Trà: búp non hái một tôm hai lá' }),
    ),
  );
}

// ── Cách pha ──────────────────────────────────────────────────────
function brewing() {
  const iconOf = { phin: 'phin', pour: 'pour', am: 'teapot' };
  const picks = ['phin', 'pour', 'am'];
  return h(
    'section',
    { class: 'brewing' },
    h(
      'div',
      { class: 'wrap' },
      head('Công thức', ['Pha sao cho ', h('em', null, 'ngon')]),
      h(
        'ul',
        { class: 'brew-row' },
        picks.map((key, i) => {
          const b = BREWS[key];
          return h(
            'li',
            { class: 'brew-tile ic-host' },
            h('span', { class: 'brew-no num' }, String(i + 1).padStart(2, '0')),
            h('span', { class: 'brew-ic' }, icon(iconOf[key], { size: 44 })),
            h('h3', null, b.label),
            h('p', null, b.tip),
            h('p', { class: 'brew-line' }, icon('scale', { size: 18 }), b.ratio),
            h('p', { class: 'brew-line' }, icon('thermo', { size: 18 }), `${b.temp}, ${b.time}`),
          );
        }),
      ),
    ),
  );
}

// ── Từ lửa rang tới tách của bạn ──────────────────────────────────
function story() {
  const steps = [
    ['flame', 'Rang xay, sao tay theo mẻ nhỏ', 'Mỗi mẻ chỉ vài chục ký, rang xay hoặc sao tay ngay trong tuần giao đi để hương còn nguyên.'],
    ['box', 'In ngày, đóng gói kín', 'Túi có van một chiều, hộp thiếc kín nắp. Ngày rang in rõ trên từng gói.'],
    ['truck', `Giao trong ${STORE.freshHours} giờ`, 'Chọn giao tiêu chuẩn hoặc giao nhanh, theo dõi đơn ngay trong mục Đơn hàng.'],
  ];
  return h(
    'section',
    { class: 'story' },
    h(
      'div',
      { class: 'wrap' },
      head('Hành trình', ['Từ lửa rang tới ', h('em', null, 'tách của bạn')]),
      h(
        'ol',
        { class: 'story-steps' },
        steps.map(([ic, title, text], i) =>
          h(
            'li',
            { class: 'ic-host' },
            h('span', { class: 'step-no num' }, i + 1),
            h('span', { class: 'step-ic' }, icon(ic, { size: 34 })),
            h('h3', null, title),
            h('p', null, text),
          ),
        ),
      ),
    ),
  );
}

// ── Hộp quà ───────────────────────────────────────────────────────
function gifts() {
  const picks = products()
    .filter((p) => p.category === 'qua')
    .slice(0, 2);
  if (!picks.length) return null;
  return h(
    'section',
    { class: 'wrap section gifts' },
    h(
      'div',
      { class: 'gifts-copy' },
      h('p', { class: 'eyebrow' }, 'Hộp quà'),
      h('h2', null, 'Gửi một buổi sáng cho ', h('em', null, 'người thương')),
      h('p', null, 'Hộp quà ghép sẵn, có thiệp viết tay theo lời bạn gửi. Đóng chống va, giao tận nhà trên toàn quốc.'),
      h('a', { class: 'btn btn-primary', href: '#/cua-hang?cat=qua' }, icon('gift', { size: 20 }), 'Xem hộp quà'),
    ),
    h(
      'ul',
      { class: 'gift-row' },
      picks.map((p) =>
        h(
          'li',
          null,
          h('a', { class: 'gift-tile', href: `#/san-pham/${p.id}`, 'aria-label': p.name, dataset: { theme: p.id } }, productArt(p), h('span', null, p.short)),
        ),
      ),
    ),
  );
}

function newsletter() {
  const input = h('input', { id: 'nl-email', type: 'email', name: 'email', placeholder: 'email@cua-ban.com', autocomplete: 'email', required: true });
  const form = h(
    'form',
    {
      class: 'newsletter-form',
      onSubmit: (e) => {
        e.preventDefault();
        toast('Cảm ơn bạn! Chúng tôi sẽ gửi thư khi có mẻ mới.');
        form.reset();
      },
    },
    h('div', { class: 'field' }, h('label', { htmlFor: 'nl-email' }, 'Email của bạn'), input),
    h('button', { class: 'btn btn-light', type: 'submit' }, 'Nhận thư mẻ mới'),
  );
  return h(
    'section',
    { class: 'newsletter' },
    h(
      'div',
      { class: 'wrap newsletter-row' },
      h(
        'div',
        null,
        h('h2', null, 'Mỗi tháng một thư về mẻ mới'),
        h('p', null, `${STORE.name} gửi thư khi có mẻ rang mới, vụ trà mới hái hoặc hộp quà mùa lễ. Mỗi tháng tối đa một lần.`),
      ),
      form,
    ),
  );
}

export function mount(root) {
  root.append(hero(), promise(), ticker(), quickPick(), categories(), featured(), terroir(), brewing(), story(), gifts(), newsletter());
}
