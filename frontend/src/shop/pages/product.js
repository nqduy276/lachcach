import { track } from '#shared/commerce/events.js';
import { deliveryWindow, zoneFor } from '#shared/commerce/pricing.js';
import { pairWith } from '#shared/commerce/recommend.js';
import { categoryById } from '#shared/data/catalog.js';
import { METHOD_LIST } from '#shared/data/methods.js';
import { ROASTS } from '#shared/data/taste.js';

import { h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { api } from '../state/api.js';
import { productById, products } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { setPageTheme } from '../ui/backdrop.js';
import { productArt, productCard, qtyStepper, wishButton } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { openDrawer } from '../ui/layout.js';
import { burstBeans, flyToCart, pairHeroArt } from '../ui/motion.js';
import { gallery, ratingLine } from '../ui/product-media.js';
import { reviewsSection } from '../ui/reviews.js';
import { alsoBoughtSection, shareBar } from '../ui/social.js';
import { brewCards, flavorChips, roastBeans, tasteMeter } from '../ui/taste-ui.js';

const stampDate = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Nhãn thông tin trên gói: nơi trồng, độ cao, chế biến, mức rang, gu và mùi vị. */
function labelCard(product, cat) {
  const rows = [
    product.origin && ['pin', 'Xuất xứ', product.origin],
    product.altitude && ['mountain', 'Độ cao', product.altitude],
    product.process && ['flame', 'Chế biến', product.process],
    product.roast && ['bean', 'Mức rang', [roastBeans(product.roast), ' ', h('span', { class: 'muted small' }, ROASTS[product.roast - 1])]],
  ].filter(Boolean);
  if (!rows.length && !product.profile) return null;
  return h(
    'section',
    { class: 'label-card', 'aria-label': 'Thông tin trên gói' },
    h('h2', null, cat.id === 'tra' ? 'Phiếu trà' : cat.id === 'ca-phe' ? 'Phiếu hạt' : 'Thông tin'),
    h(
      'dl',
      { class: 'label-facts' },
      rows.flatMap(([ic, label, value]) => [h('dt', { class: 'ic-host' }, icon(ic, { size: 18, stroke: 1.6 }), label), h('dd', null, value)]),
    ),
    tasteMeter(product),
    flavorChips(product.notes),
  );
}

/** Ghi chú dưới nút mua: chế độ bán thật nói đúng hai cách trả tiền có thật, chế độ trình diễn giữ lời cũ. */
function paymentNote() {
  const demoText = `Thanh toán bằng ${METHOD_LIST.map((m) => m.name.split(' (')[0]).join(', ')}. Thông tin thẻ được ngân hàng xác thực, cửa hàng không lưu số thẻ của bạn.`;
  return h(
    'div',
    { class: 'secure-note ic-host' },
    icon('lock', { size: 20 }),
    h('p', null, storefront.isLive() ? 'Thanh toán khi nhận hàng hoặc chuyển khoản ngân hàng. Chúng tôi không thu thông tin thẻ.' : demoText),
  );
}

export function mount(root, { segments }) {
  const product = productById(segments[0]);
  if (!product || !product.active) {
    root.append(
      h(
        'section',
        { class: 'wrap empty-page' },
        h('h1', null, 'Không tìm thấy sản phẩm'),
        h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng'),
      ),
    );
    return;
  }
  document.title = `${product.name} | Lách Tách`;
  track('view');
  api.captureRef();

  const { country } = store.get();
  const cat = categoryById(product.category);
  const zone = zoneFor(country);
  const standard = zone.options.standard;
  const stock = product.stock ?? 0;
  const soldOut = stock <= 0;
  const hasDate = product.category === 'ca-phe' || product.category === 'tra';

  let qty = 1;
  let variant = product.variant?.options[0] ?? '';

  const qtySlot = h('div');
  const paintQty = () =>
    qtySlot.replaceChildren(
      qtyStepper({
        qty,
        label: 'Số lượng',
        max: Math.max(1, Math.min(99, stock)),
        onChange: (n) => {
          qty = n;
          paintQty();
        },
      }),
    );
  paintQty();

  const variantPicker = product.variant
    ? h(
        'fieldset',
        { class: 'variant' },
        h('legend', null, product.variant.label),
        h(
          'div',
          { class: 'pills' },
          product.variant.options.map((o) =>
            h(
              'label',
              { class: 'pill' },
              h('input', { type: 'radio', name: 'variant', value: o, checked: o === variant, onChange: () => (variant = o) }),
              h('span', null, o),
            ),
          ),
        ),
      )
    : null;

  const art = productArt(product, { eager: true });
  art.classList.add('art-hero');
  const photos = gallery(product, art);
  const media = h(
    'div',
    { class: 'product-media' },
    h(
      'div',
      { class: 'media-main' },
      art,
      soldOut
        ? h('span', { class: 'badge badge-out' }, 'Hết hàng')
        : product.badge && h('span', { class: `badge${product.badge === 'Mới' ? ' badge-new' : ''}` }, product.badge),
      hasDate &&
        h(
          'div',
          { class: 'date-stamp', 'aria-label': `${cat.id === 'tra' ? 'Ngày sao' : 'Ngày rang'} ${stampDate()}` },
          h('span', null, h('small', null, cat.id === 'tra' ? 'Ngày sao' : 'Ngày rang'), h('strong', null, stampDate())),
        ),
    ),
    photos,
  );
  pairHeroArt(art);
  // Nền cả trang đổi theo món đang xem.
  setPageTheme(product.id);

  const add = () => {
    store.actions.addToCart(product.id, variant, qty);
    return true;
  };

  const pair = pairWith(product, products());
  const pairSection =
    pair.length > 0
      ? h(
          'section',
          { class: 'related' },
          h('h2', null, 'Hay đi cùng'),
          h(
            'div',
            { class: 'grid' },
            pair.map((p) => productCard(p)),
          ),
        )
      : null;
  const related = products()
    .filter((p) => p.id !== product.id && !pair.includes(p))
    .sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category))
    .slice(0, 4);
  const how = brewCards(product.brew);

  root.append(
    h(
      'section',
      { class: 'wrap product' },
      h(
        'nav',
        { class: 'crumbs', 'aria-label': 'Đường dẫn' },
        h('a', { href: '#/cua-hang' }, 'Cửa hàng'),
        h('span', { 'aria-hidden': 'true' }, '/'),
        h('a', { href: `#/cua-hang?cat=${cat.id}` }, cat.name),
        h('span', { 'aria-hidden': 'true' }, '/'),
        h('span', { 'aria-current': 'page' }, product.short),
      ),
      h(
        'div',
        { class: 'product-grid' },
        media,
        h(
          'div',
          { class: 'product-info' },
          h('p', { class: 'card-cat', style: { '--accent': cat.color } }, h('span', { class: 'dot', 'aria-hidden': 'true' }), cat.name),
          h('h1', null, product.name),
          product.spec && h('p', { class: 'product-spec' }, product.spec),
          product.rating?.count
            ? h(
                'a',
                {
                  class: 'rating-link',
                  href: '#danh-gia',
                  onClick: (e) => {
                    e.preventDefault();
                    document.getElementById('danh-gia')?.scrollIntoView({ behavior: 'smooth' });
                  },
                },
                ratingLine(product, { size: 16 }),
              )
            : null,
          product.sku && h('p', { class: 'sku muted small' }, 'Mã sản phẩm: ', h('span', { class: 'num' }, product.sku)),
          h('p', { class: 'price-lg num' }, price(product.priceVnd, country)),
          h('p', { class: 'lead' }, product.blurb),
          variantPicker,
          !soldOut && stock <= 10 && h('p', { class: 'stock-note' }, `Chỉ còn ${stock} sản phẩm`),
          h(
            'div',
            { class: 'buy-row' },
            qtySlot,
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-primary btn-lg btn-magnetic',
                disabled: soldOut,
                onClick: async () => {
                  await flyToCart(art);
                  burstBeans(document.querySelector('.cart-btn'));
                  add();
                  openDrawer();
                },
              },
              icon('bag', { size: 20 }),
              soldOut ? 'Hết hàng' : 'Thêm vào giỏ',
            ),
            wishButton(product.id),
          ),
          !soldOut &&
            h(
              'button',
              {
                type: 'button',
                class: 'btn btn-quiet btn-block',
                onClick: () => {
                  add();
                  location.hash = '#/thanh-toan';
                },
              },
              'Mua ngay',
            ),
          shareBar(product),
          h(
            'div',
            { class: 'delivery-note ic-host' },
            icon('truck', { size: 22 }),
            h(
              'p',
              null,
              h('strong', null, 'Giao toàn quốc: '),
              `${standard.days}, dự kiến ${deliveryWindow(standard)}. `,
              `Phí từ ${price(standard.vnd, country)}, miễn phí từ ${price(zone.freeFromVnd, country)}.`,
            ),
          ),
          paymentNote(),
          labelCard(product, cat),
          h(
            'div',
            { class: 'accordion' },
            h('details', { open: true }, h('summary', null, 'Mô tả'), h('p', null, product.description)),
            h(
              'details',
              null,
              h('summary', null, 'Chi tiết sản phẩm'),
              h(
                'dl',
                { class: 'spec' },
                product.details.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]),
              ),
            ),
            h(
              'details',
              null,
              h('summary', null, 'Đổi trả'),
              h(
                'p',
                null,
                'Hàng có lỗi do sản xuất hoặc vận chuyển được đổi hoặc hoàn tiền trong 14 ngày kể từ khi nhận. Cà phê và trà đã mở gói không đổi trả, trừ khi sai hàng hoặc hỏng khi giao.',
              ),
            ),
          ),
        ),
      ),
      how && h('section', { class: 'how' }, h('h2', null, 'Pha thế nào cho ngon'), how),
      reviewsSection(product),
      pairSection,
      alsoBoughtSection(product, pairSection),
      h(
        'section',
        { class: 'related' },
        h('h2', null, 'Có thể bạn cũng thích'),
        h(
          'div',
          { class: 'grid' },
          related.map((p) => productCard(p)),
        ),
      ),
    ),
  );
  return () => setPageTheme(null);
}
