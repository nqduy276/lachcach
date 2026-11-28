// Nhận diện của "Lách Tách": một hình giọt chia đôi bằng đường cong chữ S. Nửa trái là hạt cà phê (rãnh kraft, vệt sáng,
// vân nổi, vài mảnh vỏ lụa), nửa phải là lá trà (mép răng cưa, gân chính, gân bên rẽ chéo, gân nhánh, mặt lá ánh sáng).
// Đường chữ S vừa là rãnh của hạt vừa là gân chính của lá. Một lớp đất nung in lệch phía sau (cùng quy tắc "in lệch bản"
// với toàn bộ cửa hàng) và ba vạch nhỏ là tiếng "tách" khi hạt nứt.
//
// Dùng chung cho cửa hàng, trang Cách hoạt động và script xuất tệp logo (scripts/assets/export-brand.mjs).
// Màu đọc từ biến CSS để biểu tượng đổi theo nền, có giá trị mặc định khi thiếu biến. Cỡ nhỏ (dưới 34 px) tự bỏ bớt chi tiết.

import { WORDMARK } from './wordmark.generated.js';

/** Màu mặc định của bản chuẩn. */
export const BRAND_COLORS = {
  bean: '#4a2f20',
  beanLight: '#7a4d33',
  inside: '#c8ab82',
  leaf: '#466741',
  leafLight: '#7f9d6c',
  vein: '#f3ecdd',
  clay: '#a8472f',
  ink: '#2b1f17',
};

let counter = 0;
const f = (n) => Number(n.toFixed(2));
const pt = (p) => `${f(p[0])} ${f(p[1])}`;

// Hình học (hệ trục của hình giọt, gốc ở giữa, y hướng xuống, chưa xoay)
const bez = (a, b, c, d, t) => {
  const m = 1 - t;
  return [
    m * m * m * a[0] + 3 * m * m * t * b[0] + 3 * m * t * t * c[0] + t * t * t * d[0],
    m * m * m * a[1] + 3 * m * m * t * b[1] + 3 * m * t * t * c[1] + t * t * t * d[1],
  ];
};
const dbez = (a, b, c, d, t) => {
  const m = 1 - t;
  return [
    3 * m * m * (b[0] - a[0]) + 6 * m * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]),
    3 * m * m * (b[1] - a[1]) + 6 * m * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]),
  ];
};

// Mép phải gồm hai đoạn Bézier từ ngọn (0,-29) xuống gốc (0,29); mép trái là ảnh phản chiếu.
const RIGHT = [
  [
    [0, -29],
    [11, -21],
    [19, -9],
    [19, 4],
  ],
  [
    [19, 4],
    [19, 18],
    [10, 29],
    [0, 29],
  ],
];
const mirror = (seg) => seg.map(([x, y]) => [-x, y]);
const LEFT = RIGHT.map(mirror);
// Đường chữ S chia đôi hình, từ ngọn xuống gốc.
const SPINE = [
  [
    [0, -29],
    [9, -15],
    [-9, -6],
    [0, 5],
  ],
  [
    [0, 5],
    [6, 13],
    [-3, 21],
    [0, 29],
  ],
];

/** Điểm và pháp tuyến hướng ra ngoài tại u trong [0, 1] dọc một mép (hai đoạn nối nhau). */
function along(segs, u, sign = 1) {
  const k = Math.min(segs.length - 1, Math.floor(u * segs.length));
  const t = u * segs.length - k;
  const p = bez(...segs[k], t);
  const d = dbez(...segs[k], t);
  const len = Math.hypot(d[0], d[1]) || 1;
  // Pháp tuyến ra ngoài: với mép phải (đi từ ngọn xuống) là (dy, -dx); mép trái dấu ngược lại.
  return { p, n: [(sign * d[1]) / len, (-sign * d[0]) / len], t: [d[0] / len, d[1] / len] };
}

const pathOf = (segs) => `M${pt(segs[0][0])}${segs.map((s) => `C${pt(s[1])} ${pt(s[2])} ${pt(s[3])}`).join('')}`;
const reversed = (segs) =>
  segs
    .slice()
    .reverse()
    .map((s) => s.slice().reverse());
const lineTo = (pts) => pts.map((p) => `L${pt(p)}`).join('');

/** Mép phải có răng cưa: răng nhọn hướng về ngọn lá, nhỏ dần về hai đầu. */
function toothedEdge(teeth, height) {
  const pts = [];
  const u0 = 0.07;
  const u1 = 0.87;
  for (let i = 0; i < teeth; i++) {
    const ua = u0 + ((u1 - u0) * i) / teeth;
    const ub = u0 + ((u1 - u0) * (i + 1)) / teeth;
    const a = along(RIGHT, ua);
    const h = height * Math.pow(Math.sin(Math.PI * ((ua + ub) / 2)), 0.7);
    const tip = along(RIGHT, ua + (ub - ua) * 0.3);
    const mid = along(RIGHT, ua + (ub - ua) * 0.62);
    pts.push([a.p[0] - a.n[0] * 0.2, a.p[1] - a.n[1] * 0.2]);
    pts.push([tip.p[0] + tip.n[0] * h, tip.p[1] + tip.n[1] * h]);
    pts.push([mid.p[0] + mid.n[0] * h * 0.42, mid.p[1] + mid.n[1] * h * 0.42]);
  }
  for (let i = 0; i <= 6; i++) pts.push(along(RIGHT, u1 + ((1 - u1) * i) / 6).p);
  return pts;
}

function fullGeometry() {
  const teeth = toothedEdge(12, 1.2);
  const rightEdge = (pts) => `M${pt(RIGHT[0][0])}${lineTo(pts)}`;
  const spineBack = `C${pt(SPINE[1][2])} ${pt(SPINE[1][1])} ${pt(SPINE[1][0])}C${pt(SPINE[0][2])} ${pt(SPINE[0][1])} ${pt(SPINE[0][0])}Z`;
  const rightHalf = `${rightEdge(teeth)}${spineBack}`;
  const leftHalf = `${pathOf(LEFT)}${spineBack}`;
  const rightPlain = `${pathOf(RIGHT)}${spineBack}`;
  const spine = pathOf(SPINE);

  // Gân bên: rẽ chéo từ đường chữ S lên phía ngọn, uốn nhẹ, dừng cách mép một đoạn.
  const edgeX = (y) => {
    let best = null;
    for (let i = 0; i <= 120; i++) {
      const a = along(RIGHT, i / 120);
      if (!best || Math.abs(a.p[1] - y) < Math.abs(best[1] - y)) best = a.p;
    }
    return best[0];
  };
  const spineAt = (s) => {
    const k = s < 0.5 ? 0 : 1;
    return bez(...SPINE[k], (s - k * 0.5) * 2);
  };
  const veins = [];
  const branches = [];
  [0.2, 0.34, 0.48, 0.62, 0.76].forEach((s, i) => {
    const m = spineAt(s);
    const ye = m[1] - (11.6 - i * 0.75);
    const xe = edgeX(ye) - 2.4 - i * 0.15;
    veins.push(`M${pt(m)}C${pt([m[0] + 3.4, m[1] - 2.6])} ${pt([xe - 1.6, ye + 4.2])} ${pt([xe, ye])}`);
    // Gân nhánh: một nhánh nhỏ rẽ về phía ngọn ở khoảng 60% gân bên.
    const bx = m[0] + (xe - m[0]) * 0.55;
    const by = m[1] + (ye - m[1]) * 0.42;
    branches.push(`M${pt([bx, by])}L${pt([bx + 1.6, by - 2.9])}`);
    const b2x = m[0] + (xe - m[0]) * 0.36;
    const b2y = m[1] + (ye - m[1]) * 0.2;
    branches.push(`M${pt([b2x, b2y])}L${pt([b2x + 2.3, b2y + 1.3])}`);
  });

  // Vệt sáng: chạy song song mép, thụt vào trong.
  const arc = (segs, sign, ua, ub, inset, n = 8) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = along(segs, ua + ((ub - ua) * i) / n, sign);
      pts.push([a.p[0] - a.n[0] * inset, a.p[1] - a.n[1] * inset]);
    }
    return `M${pt(pts[0])}${lineTo(pts.slice(1))}`;
  };
  // Vân nổi của hạt: hai đường song song đường chữ S, dịch sang trái.
  const ridge = (dx) => {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const s = 0.08 + (0.84 * i) / 14;
      const m = spineAt(s);
      pts.push([m[0] + dx * Math.pow(Math.sin(Math.PI * s), 0.5), m[1]]);
    }
    return `M${pt(pts[0])}${lineTo(pts.slice(1))}`;
  };
  const shift = (dx) => {
    // Đường chữ S dịch ngang: dùng để vẽ rãnh kraft sát bên trái và gân chính sát bên phải.
    const seg = (s) => s.map(([x, y]) => [x + dx, y]);
    return pathOf(SPINE.map(seg));
  };
  return {
    rightHalf,
    leftHalf,
    rightPlain,
    spine,
    veins,
    branches,
    leftSheen: arc(LEFT, -1, 0.14, 0.4, 3.4),
    leftSheen2: arc(LEFT, -1, 0.47, 0.56, 3.4, 4),
    leftShade: arc(LEFT, -1, 0.62, 0.92, 1.9),
    rightShade: arc(RIGHT, 1, 0.62, 0.9, 1.9),
    rightSheen: arc(RIGHT, 1, 0.16, 0.42, 3.4),
    rightSheen2: arc(RIGHT, 1, 0.48, 0.56, 3.4, 4),
    ridge1: ridge(-5.2),
    ridge2: ridge(-9.2),
    creaseL: shift(-1.35),
    creaseR: shift(1.2),
  };
}

const G = fullGeometry();
const TRANSFORM = 'translate(32 32.4) rotate(17) scale(0.99)';
// Mảnh vỏ lụa kraft li ti dọc rãnh của hạt.
const FLECKS = [
  [-4.3, -14.4, 0.5],
  [-5.4, -4.6, 0.42],
  [-3.8, 9.8, 0.46],
  [-6.4, 14.6, 0.38],
  [-6.8, 2.6, 0.34],
  [-5.8, -9.6, 0.34],
];

/** Chuỗi SVG của biểu tượng. `colors` ghi đè màu khi cần xuất tệp có màu cố định. `detail`: 'full' | 'simple' | 'auto'. */
export function markSvg({ size = 40, title = '', colors = null, detail = 'auto' } = {}) {
  const c = colors ?? {};
  const bean = c.bean ?? 'var(--mark-bean, #4a2f20)';
  const beanLight = c.beanLight ?? 'var(--mark-bean-light, #7a4d33)';
  const inside = c.inside ?? 'var(--mark-inside, #c8ab82)';
  const leafC = c.leaf ?? 'var(--mark-leaf, #466741)';
  const leafLight = c.leafLight ?? 'var(--mark-leaf-light, #7f9d6c)';
  const vein = c.vein ?? 'var(--mark-vein, #f3ecdd)';
  const clay = c.clay ?? 'var(--mark-clay, #a8472f)';
  const ink = c.ink ?? 'var(--mark-ink, #2b1f17)';
  const full = detail === 'full' || (detail === 'auto' && size >= 34);
  const a11y = title ? `role="img" aria-label="${title.replace(/&/g, '&amp;')}"` : 'aria-hidden="true" focusable="false"';
  const right = full ? G.rightHalf : G.rightPlain;
  const line = full ? 1.15 : 1.6;

  const id = `m${++counter}-c`;
  const detailFull = `
    <path d="${G.leftShade}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" opacity="0.28"/>
    <path d="${G.rightShade}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" opacity="0.24"/>
    <path d="${G.ridge1}" fill="none" stroke="${ink}" stroke-width="0.55" stroke-linecap="round" opacity="0.34"/>
    <path d="${G.ridge2}" fill="none" stroke="${ink}" stroke-width="0.55" stroke-linecap="round" opacity="0.26"/>
    <path d="${G.leftSheen}" fill="none" stroke="${beanLight}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="${G.leftSheen2}" fill="none" stroke="${beanLight}" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>
    <g fill="${inside}" opacity="0.85">${FLECKS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <g fill="none" stroke-linecap="round">
      <path d="${G.rightSheen}" stroke="${leafLight}" stroke-width="2.4" opacity="0.75"/>
      <path d="${G.rightSheen2}" stroke="${leafLight}" stroke-width="1.2" opacity="0.6"/>
      ${G.veins.map((v) => `<path d="${v}" stroke="${vein}" stroke-width="0.62" opacity="0.92"/>`).join('')}
      ${G.branches.map((v) => `<path d="${v}" stroke="${vein}" stroke-width="0.36" opacity="0.58"/>`).join('')}
    </g>`;

  return `<svg class="brand-mark" viewBox="0 0 64 64" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" ${a11y}>
  <defs><clipPath id="${id}"><path d="${G.leftHalf}"/><path d="${right}"/></clipPath></defs>
  <g class="mark-offset" fill="${clay}" transform="translate(2.200 1.800)"><g transform="${TRANSFORM}"><path d="${G.leftHalf}"/><path d="${right}"/></g></g>
  <g transform="${TRANSFORM}" stroke-linejoin="round">
    <path d="${G.leftHalf}" fill="${bean}"/>
    <path d="${right}" fill="${leafC}"/>
    <g clip-path="url(#${id})">${full ? detailFull : ''}
      <path d="${G.creaseL}" fill="none" stroke="${ink}" stroke-width="${full ? 3.3 : 3.7}"/>
      <path d="${G.creaseL}" fill="none" stroke="${inside}" stroke-width="${full ? 1.9 : 2.1}"/>
      ${full ? `<path d="${G.creaseR}" fill="none" stroke="${vein}" stroke-width="0.95" opacity="0.95"/>` : ''}
      <path d="${G.spine}" fill="none" stroke="${ink}" stroke-width="${full ? 0.75 : 0.9}"/>
    </g>
    <path d="${G.leftHalf}" fill="none" stroke="${ink}" stroke-width="${line}"/>
    <path d="${right}" fill="none" stroke="${ink}" stroke-width="${line}"/>
  </g>
  ${full ? `<g class="mark-crack" stroke="${clay}" stroke-width="1.400" stroke-linecap="round" fill="none"><path d="M56 31.800L59.200 30.600"/><path d="M56.600 36.600L60.200 36.600"/><path d="M56 41.400L59.200 42.600"/></g>` : ''}
</svg>`;
}

/**
 * Hai nửa của biểu tượng để tách rời khi chuyển động: cùng một hình vẽ đầy đủ, mỗi bản chỉ giữ một bên đường chữ S.
 * Trả về [nửa hạt, nửa lá]; đặt chồng đúng chỗ nhau thì ghép lại thành biểu tượng nguyên vẹn.
 */
export function markHalvesSvg({ size = 120 } = {}) {
  const side = (x) => `M0 -40${pathOf(SPINE).replace(/^M/, 'L')}L0 40L${x} 40L${x} -40Z`;
  return [
    ['bean', -40],
    ['leaf', 40],
  ].map(([half, x]) => {
    const id = `m${++counter}-h`;
    return markSvg({ size, detail: 'full' })
      .replace('class="brand-mark"', `class="brand-mark mark-${half}"`)
      .replace('<defs>', `<defs><clipPath id="${id}"><path transform="${TRANSFORM}" d="${side(x)}"/></clipPath>`)
      .replace('</defs>', `</defs><g clip-path="url(#${id})">`)
      .replace(/<\/svg>$/, '</g></svg>');
  });
}

/** Chữ "Lách Tách" vẽ bằng phông Lách Tách Display, chuyển thành đường nét để không phụ thuộc phông tải xuống. */
export function wordmarkSvg({ height = 28, title = 'Lách Tách', className = 'brand-word' } = {}) {
  const w = (WORDMARK.width * height) / WORDMARK.height;
  return `<svg class="${className}" viewBox="0 0 ${WORDMARK.width} ${WORDMARK.height}" width="${f(w)}" height="${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}"><path d="${WORDMARK.d}" fill="currentColor"/></svg>`;
}

export { WORDMARK };
