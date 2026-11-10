// Bộ nhận diện của Lách Tách trên một trang: logo, tên và slogan, màu, phông chữ riêng, biểu tượng, hình sản phẩm và quy tắc "in lệch bản".
// Trang này dành cho người trình bày (mở từ Hậu trường) và là nguồn ảnh cho phần thiết kế hình ảnh trong báo cáo.

import { PRODUCTS } from '#shared/data/catalog.js';
import { FLAVORS } from '#shared/data/taste.js';

import fontUrl from '../../assets/fonts/lach-tach-display.woff?url';
import { markSvg, wordmarkSvg } from '../../common/brand.js';
import { fromHtml, h } from '../../common/dom.js';
import { artSvg } from '../art/art.js';
import { icon, ICON_NAMES } from '../ui/icons.js';

const SWATCHES = [
  ['Giấy', '--paper', 'Nền trang', 'paper'],
  ['Giấy dó', '--paper-2', 'Dải nền, ô phụ', 'paper'],
  ['Giấy trắng ngà', '--card', 'Thẻ, ô nhập liệu', 'paper'],
  ['Kraft', '--kraft', 'Mảng nền sau sản phẩm', 'paper'],
  ['Mực nâu', '--ink', 'Chữ, nút chính, khối biểu tượng', 'ink'],
  ['Mực nhạt', '--ink-2', 'Chữ phụ, ghi chú', 'ink'],
  ['Lá trà', '--leaf', 'Nhãn trà, liên kết, trạng thái tươi', 'ink'],
  ['Lá thẫm', '--leaf-deep', 'Chữ trên nền lá nhạt', 'ink'],
  ['Đất nung', '--clay', 'Con dấu, giá, lớp in lệch', 'ink'],
  ['Mật ong', '--honey', 'Điểm sáng nhỏ', 'paper'],
];

const FLAVOR_KEYS = Object.keys(FLAVORS);
const GROUPS = [
  [
    'Giao diện',
    [
      'search',
      'user',
      'heart',
      'heart-fill',
      'bag',
      'close',
      'plus',
      'minus',
      'check',
      'arrow',
      'info',
      'clock',
      'globe',
      'terminal',
      'sparkle',
      'return',
      'trash',
    ],
  ],
  ['Mua hàng và an toàn', ['truck', 'shield', 'lock', 'box', 'gift', 'card', 'check-circle', 'tag']],
  ['Hạt, lá và nơi trồng', ['bean', 'leaf', 'pin', 'mountain', 'flame', 'thermo', 'scale']],
  ['Dụng cụ pha', ['phin', 'cup', 'teapot', 'pour', 'ice', 'dripbag']],
  ['Mùi vị', FLAVOR_KEYS],
  ['Quản trị', ['chart', 'grid', 'edit']],
];

function section(title, lead, ...body) {
  return h('section', { class: 'nd-section' }, h('header', null, h('h2', null, title), lead && h('p', { class: 'muted' }, lead)), ...body);
}

function logoBoard() {
  const mark = (size) => fromHtml(markSvg({ size, title: size > 100 ? 'Biểu tượng Lách Tách' : '' }));
  const word = (height = 52) => fromHtml(wordmarkSvg({ height, title: 'Lách Tách' }));
  const lockup = (cls) => h('div', { class: `nd-logo ${cls}` }, h('span', { class: 'logo-mark' }, mark(96)), h('span', { class: 'logo-word' }, word()));
  return section(
    'Logo',
    'Một hình giọt chia đôi bằng đường cong chữ S: nửa nâu là hạt cà phê, nửa xanh là lá trà. Đường cong ấy vừa là rãnh của hạt vừa là gân chính của lá. Ba vạch nhỏ bên phải là tiếng "tách". Lớp đất nung lệch phía sau là lối in của cả cửa hàng.',
    h('div', { class: 'nd-logos' }, lockup('on-paper'), lockup('on-ink'), lockup('on-kraft')),
    h(
      'div',
      { class: 'nd-anatomy' },
      h('span', { class: 'logo-mark' }, mark(300)),
      h(
        'dl',
        null,
        ...[
          ['Rãnh và gân chính', 'Một đường cong chữ S: bên trái là rãnh kraft của hạt, bên phải là gân chính của lá, ngăn cách bằng một nét mực.'],
          ['Nửa hạt cà phê', 'Vệt sáng lớn và nhỏ ở mép, hai đường vân nổi song song với rãnh, vài mảnh vỏ lụa li ti, bóng đổ ở đáy hạt.'],
          ['Nửa lá trà', 'Mép răng cưa nhỏ hướng về ngọn, năm cặp gân bên uốn lên phía ngọn, gân nhánh mảnh, vệt sáng trên mặt lá.'],
          ['Lớp in lệch', 'Cả hình được in thêm một lớp đất nung lệch xuống phải, giống mực in trên giấy tem. Ba vạch bên phải là tiếng "tách".'],
          ['Cỡ nhỏ', 'Dưới 34 px, biểu tượng tự bỏ vân, gân nhánh và mảnh vỏ để vẫn đọc được là hạt và lá.'],
        ].flatMap(([t, d]) => [h('dt', null, t), h('dd', null, d)]),
      ),
    ),
    h(
      'div',
      { class: 'nd-sizes' },
      [96, 56, 32, 20].map((s) => h('figure', null, h('span', { class: 'logo-mark' }, mark(s)), h('figcaption', { class: 'num' }, `${s}`))),
    ),
  );
}

function nameBoard() {
  return section(
    'Tên và câu chào',
    'Lách tách là tiếng hạt cà phê nổ trong lò rang, cũng là tiếng chiếc tách chạm mặt bàn. Một cái tên nói được cả hai nửa của cửa hàng: lửa rang ở đầu, chiếc tách ở cuối.',
    h(
      'div',
      { class: 'nd-names' },
      h('div', null, h('p', { class: 'nd-cap' }, 'Tên'), h('p', { class: 'spec-brand' }, 'Lách Tách')),
      h('div', null, h('p', { class: 'nd-cap' }, 'Dòng mô tả'), h('p', { class: 'spec-label' }, 'Cà phê rang xay · Trà sao tay')),
      h(
        'div',
        null,
        h('p', { class: 'nd-cap' }, 'Câu chào'),
        h('p', { class: 'spec-brand sm' }, 'Từ tiếng ', h('em', null, 'lách tách'), ' đầu tiên đến ngụm cuối cùng.'),
      ),
    ),
  );
}

function palette() {
  const root = getComputedStyle(document.documentElement);
  return section(
    'Màu sắc',
    'Màu trung tính (giấy, mực) cùng một họ hue, nên đặt cạnh nhau không bao giờ lệch tông. Ba màu nhấn mỗi màu một việc riêng và đủ nhẹ để đi cùng nhau.',
    h(
      'ul',
      { class: 'nd-swatches' },
      SWATCHES.map(([name, token, use, text]) => {
        const hex = root.getPropertyValue(token).trim().toUpperCase();
        return h('li', { style: { '--c': `var(${token})` }, class: `text-${text}` }, h('strong', null, name), h('code', null, hex), h('span', null, use));
      }),
    ),
  );
}

const GLYPHS = 'AÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬBCDĐEÈÉẺẼẸÊỀẾỂỄỆFGHIÌÍỈĨỊJKLMNOÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢPQRSTUÙÚỦŨỤƯỪỨỬỮỰVWXYỲÝỶỸỴZ'.split('');

function typeSpecimen() {
  return section(
    'Chữ',
    'Phông riêng "Lách Tách Display" cho tên, tiêu đề và những chữ lớn: mỗi nét là một nhát bút bản rộng, nên nét dọc dày, nét ngang mỏng và đầu nét vát chéo như cắt bằng kéo. Nhãn dùng sans thu hẹp; nội dung dùng Be Vietnam Pro vì đọc rõ cả khi dấu tiếng Việt chồng nhau.',
    h(
      'div',
      { class: 'nd-type' },
      h(
        'div',
        null,
        h('p', { class: 'nd-cap' }, 'Tên và tiêu đề · Lách Tách Display'),
        h('p', { class: 'spec-display' }, 'Từ tiếng ', h('em', null, 'lách tách'), ' đầu tiên đến ngụm cuối cùng.'),
      ),
      h(
        'div',
        null,
        h('p', { class: 'nd-cap' }, 'Nhãn · Bricolage Grotesque thu hẹp'),
        h('p', { class: 'spec-label' }, 'Ngày rang 04.10 · Mẻ nhỏ · Giao 48 giờ'),
      ),
      h(
        'div',
        null,
        h('p', { class: 'nd-cap' }, 'Nội dung · Be Vietnam Pro'),
        h(
          'p',
          { class: 'spec-body' },
          'Mỗi gói in rõ ngày rang hoặc ngày sao, để bạn biết mình đang uống cà phê và trà của tuần nào. Ở đâu cũng pha được ly phin như ở nhà.',
        ),
      ),
    ),
    h('p', { class: 'nd-cap' }, 'Bảng chữ của Lách Tách Display (chữ hoa có dấu tiếng Việt)'),
    h('p', { class: 'nd-glyphs', 'aria-hidden': 'true' }, GLYPHS.join(' ')),
    h('p', { class: 'nd-glyphs lower', 'aria-hidden': 'true' }, 'aăâbcdđeêghiklmnoôơpqrstuưvxy 0123456789 &?!.,:;()%₫'),
    h(
      'p',
      { class: 'muted small' },
      'Phông do nhóm tự dựng bằng mã nguồn (scripts/fonts): tải ',
      h('a', { href: fontUrl, download: 'lach-tach-display.woff' }, 'tệp WOFF'),
      '. Cấp phép SIL Open Font License 1.1.',
    ),
  );
}

function iconSheet() {
  return section(
    'Biểu tượng',
    `${ICON_NAMES.length} biểu tượng vẽ tay trên lưới 32. Mỗi cái là một khối mực kèm lớp màu nhấn in lệch phía sau; chỗ khoét hoặc rãnh để lộ màu nhấn ra. Rê chuột để xem chuyển động riêng.`,
    GROUPS.map(([title, names]) =>
      h(
        'div',
        { class: 'nd-icon-group' },
        h('h3', null, title),
        h(
          'ul',
          { class: 'nd-icons' },
          names.map((n) => h('li', { class: 'ic-host' }, icon(n, { size: 56 }), h('code', null, n))),
        ),
      ),
    ),
    h(
      'div',
      { class: 'nd-icon-group' },
      h('h3', null, 'Các cỡ dùng trong cửa hàng'),
      h(
        'ul',
        { class: 'nd-icon-sizes' },
        [16, 20, 24, 32, 48].map((s) =>
          h(
            'li',
            { class: 'ic-host' },
            icon('bag', { size: s }),
            icon('flame', { size: s }),
            icon('phin', { size: s }),
            icon('gift', { size: s }),
            h('code', { class: 'num' }, `${s}px`),
          ),
        ),
      ),
    ),
  );
}

function artSheet() {
  const seen = new Set();
  const items = PRODUCTS.filter((p) => !seen.has(p.art) && seen.add(p.art));
  return section(
    'Hình sản phẩm',
    `${items.length} hình vẽ bằng SVG theo cùng lối in: nét mực nâu, mảng màu phẳng, bóng là lớp màu in lệch chứ không phải đổ bóng mờ. Mỗi hình có bộ phận chuyển động riêng khi rê chuột.`,
    h(
      'ul',
      { class: 'nd-arts' },
      items.map((p) => h('li', { class: 'card-link' }, h('div', { class: 'nd-art' }, fromHtml(artSvg(p.art, p.name))), h('code', null, p.art))),
    ),
  );
}

export const title = 'Bộ nhận diện';

export function mount(root) {
  root.append(
    h(
      'div',
      { class: 'wrap nd' },
      h(
        'header',
        { class: 'nd-head' },
        h('p', { class: 'eyebrow' }, 'Bộ nhận diện'),
        h('h1', null, 'Lách Tách trên một trang'),
        h(
          'p',
          { class: 'muted' },
          'Logo, tên, màu, phông chữ, biểu tượng và hình sản phẩm dùng trong cửa hàng. Mọi thứ đều xuất phát từ ba vật: hạt cà phê, lá trà và tờ giấy in.',
        ),
      ),
      logoBoard(),
      nameBoard(),
      palette(),
      typeSpecimen(),
      iconSheet(),
      artSheet(),
    ),
  );
}
