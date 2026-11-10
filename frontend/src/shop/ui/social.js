// Bán hàng qua mạng xã hội: thanh chia sẻ sản phẩm (Facebook, ứng dụng khác như Zalo qua hộp chia sẻ của điện thoại, sao chép liên kết,
// chú thích sẵn cho TikTok) và khối "Khách thường mua kèm" lấy từ đơn thật. Liên kết chia sẻ trỏ tới /share/<mã> của máy chủ
// (trang có thẻ xem trước Open Graph cho Facebook và Zalo), kèm mã giới thiệu của khách nếu đã từng mua để bạn bè được giảm giá.

import { h } from '../../common/dom.js';
import { api } from '../state/api.js';
import { productById } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { productCard, toast } from './components.js';
import { icon } from './icons.js';

const myCode = () => store.get().orders.find((o) => o.account?.referralCode)?.account.referralCode ?? '';

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(text);
  }
}

/** Thanh chia sẻ; trả về phần tử rỗng ẩn đi nếu không có máy chủ (liên kết xem trước cần máy chủ). */
export function shareBar(product) {
  const bar = h('div', { class: 'share-bar', hidden: true, role: 'group', 'aria-label': 'Chia sẻ sản phẩm' });
  api.available().then((ok) => {
    if (!ok) return;
    const ref = myCode();
    const url = api.shareUrl(product.id, ref);
    const caption =
      `${product.name} (${product.spec ?? ''}): ${product.blurb ?? ''} Giá ${product.priceVnd.toLocaleString('vi-VN')} ₫. Cà phê rang xay, trà sao tay của Lách Tách.`.replace(
        /\s+/g,
        ' ',
      );
    const log = (channel) => api.share(product.id, channel, ref).catch(() => {});
    bar.hidden = false;
    // append của DOM in chữ "undefined" cho giá trị rỗng (vd. trình duyệt không có navigator.share): lọc trước khi thêm.
    const parts = [
      h('span', { class: 'share-label' }, icon('share', { size: 18 }), 'Chia sẻ'),
      h(
        'a',
        {
          class: 'btn btn-quiet btn-small',
          href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
          target: '_blank',
          rel: 'noopener noreferrer',
          onClick: () => log('facebook'),
        },
        'Facebook',
      ),
      navigator.share &&
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet btn-small',
            onClick: () => {
              log('native');
              navigator.share({ title: product.name, text: caption, url }).catch(() => {});
            },
          },
          'Zalo và ứng dụng khác',
        ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet btn-small',
          onClick: () => {
            log('copy');
            copy(url, 'Đã sao chép liên kết');
          },
        },
        'Sao chép liên kết',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet btn-small',
          onClick: () => {
            log('tiktok');
            copy(`${caption} ${url} #lachtach #caphe #tra`, 'Đã sao chép chú thích cho TikTok');
          },
        },
        'Chú thích TikTok',
      ),
      ref && h('p', { class: 'small muted' }, `Liên kết có mã giới thiệu ${ref}: bạn bè mua lần đầu được giảm 30.000 ₫.`),
    ];
    bar.append(...parts.filter(Boolean));
  });
  return bar;
}

/**
 * "Khách thường mua kèm": tính từ các đơn đã thanh toán. Chỉ thay thế khối "Hay đi cùng" cố định khi máy chủ đã có đủ đơn
 * (source = 'orders'); chưa đủ dữ liệu thì giữ nguyên khối cố định.
 */
export function alsoBoughtSection(product, fallbackSection) {
  const section = h('section', { class: 'related also-bought', hidden: true });
  api.available().then(async (ok) => {
    if (!ok) return;
    try {
      const data = await api.alsoBought(product.id);
      if (data.source !== 'orders') return;
      const picks = data.items.map((i) => ({ item: i, product: productById(i.id) })).filter((r) => r.product?.active);
      if (!picks.length) return;
      section.append(
        h('h2', null, 'Khách thường mua kèm'),
        h('p', { class: 'muted small' }, `Tính từ ${data.ordersAnalyzed} đơn đã thanh toán có ${product.short}.`),
        h(
          'div',
          { class: 'grid' },
          picks.map(({ item, product: p }) => h('div', { class: 'also-item' }, productCard(p), h('p', { class: 'small muted' }, item.reason))),
        ),
      );
      section.hidden = false;
      if (fallbackSection) fallbackSection.hidden = true;
    } catch {
      // giữ khối cố định
    }
  });
  return section;
}
