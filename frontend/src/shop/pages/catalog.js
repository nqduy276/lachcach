import { CATEGORIES, categoryById } from '#shared/data/catalog.js';

import { h } from '../../common/dom.js';
import { products } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { productCard } from '../ui/components.js';
import { figure, PHOTOS } from '../ui/photos.js';

export const title = 'Cửa hàng';

/** Ảnh đầu trang cho nhóm hàng có ảnh thật. */
const CATEGORY_PHOTO = { 'ca-phe': 'caPhe', tra: 'laTra' };

const PRICE_BANDS = [
  ['Dưới 150.000 ₫', 0, 150_000],
  ['150.000 đến 400.000 ₫', 150_000, 400_000],
  ['400.000 ₫ đến 1 triệu', 400_000, 1_000_000],
  ['Trên 1 triệu', 1_000_000, Infinity],
];

const SORTS = {
  'noi-bat': ['Nổi bật', (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))],
  'gia-tang': ['Giá thấp đến cao', (a, b) => a.priceVnd - b.priceVnd],
  'gia-giam': ['Giá cao đến thấp', (a, b) => b.priceVnd - a.priceVnd],
  ten: ['Tên A đến Z', (a, b) => a.short.localeCompare(b.short, 'vi')],
};

/** Dựng địa chỉ mới từ bộ lọc hiện tại, ghi đè bằng `patch` (giá trị rỗng nghĩa là bỏ lọc đó). */
function href(query, patch) {
  const next = new URLSearchParams(query);
  for (const [k, v] of Object.entries(patch)) {
    if (v == null || v === '') next.delete(k);
    else next.set(k, v);
  }
  const text = next.toString();
  return `#/cua-hang${text ? `?${text}` : ''}`;
}

export function mount(root, { query }) {
  const { country } = store.get();
  const cat = query.get('cat') ?? '';
  const q = (query.get('q') ?? '').trim();
  const band = query.get('gia') ?? '';
  const badge = query.get('badge') ?? '';
  const sort = SORTS[query.get('sap-xep')] ? query.get('sap-xep') : 'noi-bat';

  const [minP, maxP] = band ? band.split('-').map(Number) : [0, Infinity];
  const results = products()
    .filter(
      (p) =>
        (!cat || p.category === cat) &&
        (!badge || p.badge === badge) &&
        p.priceVnd >= minP &&
        p.priceVnd < (maxP || Infinity) &&
        (!q || `${p.name} ${p.origin} ${p.blurb}`.toLowerCase().includes(q.toLowerCase())),
    )
    .sort(SORTS[sort][1]);

  const active = cat ? categoryById(cat) : null;
  const heading = q ? `Kết quả cho "${q}"` : badge ? badge : (active?.name ?? 'Tất cả sản phẩm');

  const sortSelect = h(
    'select',
    { id: 'sort', 'aria-label': 'Sắp xếp', onChange: (e) => (location.hash = href(query, { 'sap-xep': e.target.value === 'noi-bat' ? '' : e.target.value })) },
    Object.entries(SORTS).map(([id, [label]]) => h('option', { value: id, selected: id === sort }, label)),
  );

  const filterLink = (label, patch, on) =>
    h('a', { class: `filter-link${on ? ' is-on' : ''}`, href: href(query, patch), 'aria-current': on ? 'true' : null }, label);

  const activeChips = [
    q && ['Từ khóa: ' + q, { q: '' }],
    cat && [`Nhóm: ${active.name}`, { cat: '' }],
    badge && [`Nhãn: ${badge}`, { badge: '' }],
    band && [`Giá: ${PRICE_BANDS.find(([, a, b]) => `${a}-${b === Infinity ? 0 : b}` === band)?.[0] ?? band}`, { gia: '' }],
  ].filter(Boolean);

  root.append(
    h(
      'section',
      { class: 'wrap catalog' },
      h(
        'header',
        { class: 'catalog-head' },
        h('h1', null, heading),
        h(
          'p',
          { class: 'muted', 'aria-live': 'polite' },
          `${results.length} sản phẩm. Giá hiện bằng ${country === 'VN' ? 'VND' : 'tiền của nước bạn chọn ở góc trên'}.`,
        ),
      ),
      active && CATEGORY_PHOTO[active.id] && figure(PHOTOS[CATEGORY_PHOTO[active.id]], { className: 'cat-photo', lazy: false }),
      h(
        'div',
        { class: 'catalog-grid' },
        h(
          'aside',
          { class: 'filters', 'aria-label': 'Bộ lọc' },
          h(
            'section',
            null,
            h('h2', null, 'Nhóm hàng'),
            h(
              'ul',
              null,
              h('li', null, filterLink('Tất cả', { cat: '' }, !cat)),
              CATEGORIES.map((c) => h('li', null, filterLink(c.name, { cat: c.id }, cat === c.id))),
            ),
          ),
          h(
            'section',
            null,
            h('h2', null, 'Khoảng giá'),
            h(
              'ul',
              null,
              h('li', null, filterLink('Mọi mức giá', { gia: '' }, !band)),
              PRICE_BANDS.map(([label, a, b]) => {
                const v = `${a}-${b === Infinity ? 0 : b}`;
                return h('li', null, filterLink(label, { gia: v }, band === v));
              }),
            ),
          ),
          h(
            'section',
            null,
            h('h2', null, 'Nhãn'),
            h(
              'ul',
              null,
              ['Bán chạy', 'Mới', 'Quà tặng'].map((b) => h('li', null, filterLink(b, { badge: badge === b ? '' : b }, badge === b))),
            ),
          ),
        ),
        h(
          'div',
          { class: 'catalog-main' },
          h(
            'div',
            { class: 'toolbar' },
            h(
              'ul',
              { class: 'active-filters' },
              activeChips.map(([label, patch]) =>
                h('li', null, h('a', { class: 'chip-x', href: href(query, patch), 'aria-label': `Bỏ lọc: ${label}` }, label, ' ×')),
              ),
            ),
            h('label', { class: 'sort' }, h('span', null, 'Sắp xếp'), sortSelect),
          ),
          results.length
            ? h(
                'div',
                { class: 'grid' },
                results.map((p) => productCard(p)),
              )
            : h(
                'div',
                { class: 'empty-state' },
                h('h2', null, 'Chưa có sản phẩm khớp'),
                h('p', null, 'Thử bỏ bớt bộ lọc hoặc tìm từ khóa khác.'),
                h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem tất cả sản phẩm'),
              ),
        ),
      ),
    ),
  );
}
