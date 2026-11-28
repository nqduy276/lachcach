// Màn mở đầu của trang chủ, khoảng 2 giây: hai tấm màn nâu cà phê và xanh trà ghép theo đường chữ S, hai nửa biểu tượng (hạt và lá)
// tiến vào ghép lại, hạt nứt "lách tách", chữ Lách Tách mọc lên; rồi hai tấm màn tách theo đường chữ S, nửa hạt đi theo màn cà phê,
// nửa lá đi theo màn trà, để lộ hero cũng chia đôi đúng như thế. Điện thoại: hero xếp chồng nên màn tách trên dưới.
//
// Chỉ chạy khi mở thẳng trang chủ, một lần mỗi phiên. Màn không nhận chuột: bấm, cuộn hay gõ phím vẫn tới trang bên dưới và mở màn ngay.
// Không chạy khi người dùng bật "giảm chuyển động", khi tab đang ẩn, hay trong trình duyệt tự động (kiểm thử, chụp màn hình).

import { markHalvesSvg, wordmarkSvg } from '../../common/brand.js';
import { fromHtml, h } from '../../common/dom.js';

import { prefersReducedMotion } from './motion.js';

const SEEN = 'lachtach:intro';
const PARTING_MS = 1380; // lúc hai tấm màn bắt đầu tách (khớp với styles/intro.css)
const OPENED_MS = 2050; // lúc hai tấm màn đã mở hết
const SKIP_ON = ['pointerdown', 'keydown', 'wheel', 'touchstart']; // khách thao tác thì mở màn ngay

// Đường chữ S và hai tấm màn. Ngang: khung 200 x 100, đường gặp nhau ở x = 100. Dọc (điện thoại): khung 100 x 200, ở y = 100.
const SHAPES = {
  x: {
    box: '0 0 200 100',
    seam: 'M100 0C106 18 94 34 100 50C106 66 94 82 100 100',
    coffee: 'M0 0H100C106 18 94 34 100 50C106 66 94 82 100 100H0Z',
    tea: 'M200 0H100C106 18 94 34 100 50C106 66 94 82 100 100H200Z',
  },
  y: {
    box: '0 0 100 200',
    seam: 'M0 100C18 104 34 96 50 100C66 104 82 96 100 100',
    coffee: 'M0 0V100C18 104 34 96 50 100C66 104 82 96 100 100V0Z',
    tea: 'M0 200V100C18 104 34 96 50 100C66 104 82 96 100 100V200Z',
  },
};

// Mảnh vỏ lụa văng ra lúc hạt nứt: hướng bay (px), cỡ, màu.
const CHAFF = [
  [34, -30, 5, '#d2b08c'],
  [52, -8, 4, '#e6c9a6'],
  [44, 20, 5, '#d4795f'],
  [24, 36, 3, '#d2b08c'],
  [60, -36, 3, '#d49b35'],
  [16, -42, 4, '#e6c9a6'],
];

const isHome = () => ['', '#', '#/'].includes(location.hash.split('?')[0]);

function shouldPlay() {
  if (!isHome() || prefersReducedMotion() || navigator.webdriver || document.visibilityState === 'hidden') return false;
  try {
    if (sessionStorage.getItem(SEEN)) return false;
    sessionStorage.setItem(SEEN, '1');
  } catch {
    // không lưu được (chế độ riêng tư chặn bộ nhớ): vẫn chạy, chỉ là có thể chạy lại ở lần tải sau
  }
  return true;
}

const panel = (shape, side) =>
  fromHtml(`<svg class="intro-panel intro-${side}" viewBox="${shape.box}" preserveAspectRatio="none" aria-hidden="true"><path d="${shape[side]}"/></svg>`);

/** Phát màn mở đầu nếu hợp lệ. Gọi một lần, trước khi vẽ trang, để không thấy hero lóe lên trước màn. */
export function playIntro() {
  if (!shouldPlay()) return;
  const axis = matchMedia('(max-width: 860px)').matches ? 'y' : 'x';
  const shape = SHAPES[axis];
  const [bean, leaf] = markHalvesSvg({ size: 132 });

  const intro = h(
    'div',
    { class: 'intro', 'data-axis': axis, 'aria-hidden': 'true' },
    panel(shape, 'coffee'),
    panel(shape, 'tea'),
    fromHtml(
      `<svg class="intro-seam" viewBox="${shape.box}" preserveAspectRatio="none" aria-hidden="true"><path d="${shape.seam}" vector-effect="non-scaling-stroke"/></svg>`,
    ),
    h(
      'div',
      { class: 'intro-center' },
      h(
        'div',
        { class: 'intro-mark' },
        h('span', { class: 'intro-half is-bean' }, fromHtml(bean)),
        h('span', { class: 'intro-half is-leaf' }, fromHtml(leaf)),
        ...CHAFF.map(([x, y, size, color]) => h('i', { class: 'intro-chaff', style: { '--x': `${x}px`, '--y': `${y}px`, '--s': `${size}px`, '--c': color } })),
      ),
      h('div', { class: 'intro-word' }, fromHtml(wordmarkSvg({ height: 46, className: 'intro-wordmark' }))),
      h('p', { class: 'intro-tag' }, 'Cà phê rang xay', h('span', { class: 'intro-dot' }), 'Trà sao tay'),
    ),
  );

  // Chữ hero đứng chờ khi màn còn đóng ('on') và chạy theo nhịp thường từ lúc màn bắt đầu tách ('open'); xem styles/intro.css.
  const root = document.documentElement;
  root.dataset.intro = 'on';
  document.body.append(intro);
  const parting = setTimeout(() => (root.dataset.intro = 'open'), PARTING_MS);

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    intro.remove();
    for (const type of SKIP_ON) removeEventListener(type, skip, true);
    // Giữ thuộc tính tới khi rời trang chủ để đường giữa hero không vẽ lại lần nữa.
    addEventListener('hashchange', () => delete root.dataset.intro, { once: true });
  };
  const skip = () => {
    if (done || intro.classList.contains('is-skipping')) return;
    intro.classList.add('is-skipping');
    clearTimeout(parting);
    delete root.dataset.intro; // hero vào trang ngay theo nhịp thường
    setTimeout(finish, 380);
  };
  for (const type of SKIP_ON) addEventListener(type, skip, { capture: true, passive: true });
  setTimeout(finish, OPENED_MS + 80);
}
