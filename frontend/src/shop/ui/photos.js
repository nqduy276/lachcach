// Ảnh thật dùng trong cửa hàng, lấy từ Wikimedia Commons. Mỗi ảnh có tác giả, giấy phép và liên kết về trang gốc;
// figure() luôn in dòng ghi nguồn bấm được dưới ảnh để tuân thủ giấy phép (CC0 và phạm vi công cộng không bắt buộc nhưng vẫn ghi).
// Tệp nằm trong frontend/src/assets/photos để Vite gói và đổi tên theo nội dung, đường dẫn tương đối nên chạy được ở mọi thư mục.

import caPhe from '../../assets/photos/ca-phe-buon-ma-thuot.jpg?url';
import doiChe from '../../assets/photos/doi-che-thai-nguyen.jpg?url';
import laTra from '../../assets/photos/la-tra-xanh.jpg?url';
import { h } from '../../common/dom.js';

export const PHOTOS = {
  caPhe: {
    src: caPhe,
    width: 1021,
    height: 642,
    alt: 'Cành cà phê chín với những chùm quả đỏ và vàng bên cạnh lá xanh',
    title: 'Quả cà phê chín trên cành, Tây Nguyên',
    author: 'Daniel Schearf (VOA)',
    license: 'Phạm vi công cộng',
    page: 'https://commons.wikimedia.org/wiki/File:Vietnam_coffee_beans_VOA.jpg',
  },
  doiChe: {
    src: doiChe,
    width: 1500,
    height: 844,
    alt: 'Đồi chè xanh thành hàng dưới trời quang ở Thái Nguyên',
    title: 'Đồi chè Thái Nguyên',
    author: 'Bacthai20',
    license: 'CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Tea_hill_in_Thai_Nguyen.jpg',
  },
  laTra: {
    src: laTra,
    width: 1200,
    height: 898,
    alt: 'Búp và lá chè non xanh tươi có mép răng cưa nhỏ dưới nắng',
    title: 'Búp chè non, mép lá có răng cưa',
    author: 'たね',
    license: 'CC BY-SA 3.0',
    page: 'https://commons.wikimedia.org/wiki/File:Green_tea_leaves.jpg',
  },
};

/** Dòng ghi nguồn: tên ảnh, tác giả, giấy phép, đều bấm được về Wikimedia Commons. */
export function credit(photo) {
  return h(
    'small',
    { class: 'photo-credit' },
    'Ảnh: ',
    h('a', { href: photo.page, target: '_blank', rel: 'noopener noreferrer' }, photo.title),
    `, ${photo.author}, ${photo.license}, Wikimedia Commons`,
  );
}

/** <figure> có ảnh, chú thích và nguồn. `lazy` mặc định bật vì hầu hết ảnh nằm dưới màn hình đầu. */
export function figure(photo, { caption = '', lazy = true, className = '' } = {}) {
  return h(
    'figure',
    { class: `photo ${className}`.trim() },
    h(
      'div',
      { class: 'photo-frame' },
      h('img', { src: photo.src, alt: photo.alt, width: photo.width, height: photo.height, loading: lazy ? 'lazy' : 'eager', decoding: 'async' }),
    ),
    h('figcaption', null, caption && h('span', { class: 'photo-caption' }, caption), credit(photo)),
  );
}
