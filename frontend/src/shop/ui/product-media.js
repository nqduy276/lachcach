// Ảnh sản phẩm: lấy đường dẫn an toàn, ô ảnh có thể thay bằng hình minh họa, thư viện ảnh nhỏ ở trang chi tiết, dòng ghi nguồn và sao đánh giá.

import { fromHtml, h, svg } from '../../common/dom.js';
import { artSvg } from '../art/art.js';
import { api } from '../state/api.js';

/** Chỉ nhận ảnh đã tải lên máy chủ hoặc ảnh đóng gói sẵn trong thư mục products; máy chủ kiểm tra cùng quy tắc này khi lưu. */
const SAFE_SRC = /^(\/uploads\/[a-f0-9]{16}|products\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp))$/;

export const photoUrl = (src) => (src.startsWith('/uploads/') ? `${api.base}${src}` : `./${src}`);

export const productPhotos = (product) => (Array.isArray(product.photos) ? product.photos.filter((p) => SAFE_SRC.test(String(p?.src ?? ''))) : []);

/** Dòng ghi nguồn của một ảnh: tác giả, giấy phép và liên kết về trang gốc. Ảnh do cửa hàng tự chụp không có dòng này. */
export function photoCredit(photo) {
  const c = photo?.credit;
  if (!c?.author) return null;
  const link = /^https:\/\//.test(c.page ?? '') ? h('a', { href: c.page, target: '_blank', rel: 'noopener noreferrer' }, 'xem ảnh gốc') : null;
  return h('small', { class: 'photo-credit' }, 'Ảnh minh họa: ', c.author, c.license && `, ${c.license}`, link && [' · ', link]);
}

/** Phần tử ảnh bên trong ô sản phẩm (cắt vuông, không méo). */
export function tilePhoto(product, photo, { eager = false } = {}) {
  return h('img', {
    class: 'tile-photo',
    src: photoUrl(photo.src),
    alt: photo.alt || product.name,
    loading: eager ? 'eager' : 'lazy',
    decoding: 'async',
    draggable: false,
  });
}

/**
 * Thư viện ảnh ở trang chi tiết: các ảnh thật cộng hình minh họa của thương hiệu. Bấm ảnh nhỏ thì ô lớn (`tile`) đổi theo,
 * giữ nguyên chính phần tử `tile` vì hiệu ứng nghiêng và bay vào giỏ đang bám vào nó.
 */
export function gallery(product, tile) {
  const photos = productPhotos(product);
  if (!photos.length) return null;
  const credit = h('div', { class: 'gallery-credit' });
  const items = [...photos.map((photo) => ({ photo })), { art: true }];
  const buttons = items.map((item, i) =>
    h(
      'button',
      { type: 'button', class: 'thumb', 'aria-label': item.art ? 'Hình minh họa bao bì' : `Ảnh ${i + 1} của ${photos.length}`, onClick: () => show(i) },
      item.photo
        ? h('img', { src: photoUrl(item.photo.src), alt: '', loading: 'lazy', decoding: 'async', draggable: false })
        : h('span', { class: 'thumb-art' }, fromHtml(artSvg(product.art, ''))),
    ),
  );
  function show(i) {
    const item = items[i];
    tile.classList.toggle('has-photo', Boolean(item.photo));
    tile.replaceChildren(item.photo ? tilePhoto(product, item.photo, { eager: true }) : fromHtml(artSvg(product.art, product.name)));
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    credit.replaceChildren(...[item.photo && photoCredit(item.photo)].filter(Boolean));
  }
  show(0);
  return h('div', { class: 'gallery' }, h('div', { class: 'thumbs', role: 'group', 'aria-label': 'Ảnh sản phẩm' }, buttons), credit);
}

const STAR = 'M12 2.6l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6L2.5 9.5l6.6-.8z';

/** Năm sao tô theo điểm trung bình (đến nửa sao). `label` là câu đọc cho trình đọc màn hình. */
export function stars(avg, { size = 16, label } = {}) {
  const el = svg('svg', { class: 'stars', viewBox: '0 0 120 24', width: size * 5, height: size, role: 'img', 'aria-label': label ?? `${avg} trên 5 sao` });
  const id = `s${Math.random().toString(36).slice(2, 8)}`;
  const fill = Math.max(0, Math.min(5, avg)) * 24;
  el.append(
    svg('defs', null, svg('clipPath', { id }, svg('rect', { width: fill, height: 24 }))),
    svg(
      'g',
      { class: 'stars-off' },
      [0, 1, 2, 3, 4].map((i) => svg('path', { d: STAR, transform: `translate(${i * 24} 0)` })),
    ),
    svg(
      'g',
      { class: 'stars-on', 'clip-path': `url(#${id})` },
      [0, 1, 2, 3, 4].map((i) => svg('path', { d: STAR, transform: `translate(${i * 24} 0)` })),
    ),
  );
  return el;
}

/** "★★★★☆ 4,6 (12 đánh giá)" gọn cho thẻ sản phẩm; null khi chưa có đánh giá thật nào. */
export function ratingLine(product, { size = 14 } = {}) {
  const r = product.rating;
  if (!r?.count) return null;
  return h(
    'p',
    { class: 'rating-line' },
    stars(r.avg, { size, label: `${String(r.avg).replace('.', ',')} trên 5 sao, ${r.count} đánh giá` }),
    h('span', { class: 'num' }, String(r.avg).replace('.', ',')),
    h('span', { class: 'muted' }, `(${r.count})`),
    product.sold ? h('span', { class: 'sold' }, `Đã bán ${product.sold}`) : null,
  );
}
