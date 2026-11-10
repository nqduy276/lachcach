// Xương chữ của phông Lách Tách Display (xem pen.mjs). Mỗi ký tự là danh sách nét; mỗi nét là danh sách điểm [x, y].
// Quy ước: B = đường cơ sở của xương chữ, X = chiều cao chữ thường, C = chữ hoa, A = nét sổ lên, D = nét sổ xuống.
// Dấu thanh và dấu mũ được vẽ bằng cùng một ngòi bút rồi đặt lên trên chữ nền (xem `compose`).

import { FRAME } from './pen.mjs';

const { base: B, x: X, cap: C, asc: A, desc: D } = FRAME;
const M = (B + X) / 2;
const rad = (d) => (d * Math.PI) / 180;

/** Cung elip từ góc a0 đến a1 (độ, ngược chiều kim đồng hồ là dương). */
export function arc(cx, cy, rx, ry, a0, a1, step = 10) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n);
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
}
const ring = (cx, cy, rx, ry) => arc(cx, cy, rx, ry, 90, 450);
const round = (cx, cy, r = 38) => withPen([[cx, cy]], r);
const withNib = (s, k) => Object.assign(s, { nib: k });
const withPen = (s, r) => Object.assign(s, { pen: r });
const mapStroke = (s, f) => Object.assign(s.map(f), { nib: s.nib, pen: s.pen });
/** Chấm: một nét rất ngắn bằng ngòi nhỏ, nhìn như giọt mực hình thoi. */
const dot = (x, y, h = 0, r = 24) =>
  withPen(
    h
      ? [
          [x, y],
          [x, y + h],
        ]
      : [[x, y]],
    r,
  );
const rot180 = (strokes, xc, yc) => strokes.map((s) => mapStroke(s, ([x, y]) => [2 * xc - x, 2 * yc - y]));

const bowl = () => ring(150, M, 150, (X - B) / 2);

// ── Chữ thường ─────────────────────────────────────────────────────
const arch = (cx, r, top = X) => arc(cx, top - r, r, r, 180, 0);
const lower = {
  a: [
    bowl(),
    [
      [300, X],
      [300, B],
    ],
  ],
  b: [
    [
      [0, A],
      [0, B],
    ],
    bowl(),
  ],
  c: [arc(150, M, 150, (X - B) / 2, 50, 310)],
  d: [
    bowl(),
    [
      [300, A],
      [300, B],
    ],
  ],
  e: [
    [
      [0, M + 4],
      [300, M + 4],
    ],
    arc(150, M, 150, (X - B) / 2, 0, 322),
  ],
  f: [
    [
      [100, B],
      [100, 620],
    ],
    arc(210, 620, 110, A - 620 + 40, 180, 72),
    [
      [0, X],
      [210, X],
    ],
  ],
  g: [
    bowl(),
    [
      [300, X],
      [300, -30],
    ],
    arc(150, -30, 150, 156, 0, -168),
  ],
  h: [
    [
      [0, A],
      [0, B],
    ],
    arch(150, 150),
    [
      [300, X - 150],
      [300, B],
    ],
  ],
  i: [
    [
      [0, X],
      [0, B],
    ],
    dot(0, 596, 0, 27),
  ],
  j: [
    [
      [120, X],
      [120, -30],
    ],
    arc(20, -30, 100, 156, 0, -168),
    dot(120, 596, 0, 27),
  ],
  k: [
    [
      [0, A],
      [0, B],
    ],
    [
      [240, X],
      [0, 190],
    ],
    [
      [88, 246],
      [250, B],
    ],
  ],
  l: [
    [
      [0, A],
      [0, B],
    ],
  ],
  m: [
    [
      [0, X],
      [0, B],
    ],
    arch(130, 130),
    [
      [260, X - 130],
      [260, B],
    ],
    arch(390, 130),
    [
      [520, X - 130],
      [520, B],
    ],
  ],
  n: [
    [
      [0, X],
      [0, B],
    ],
    arch(150, 150),
    [
      [300, X - 150],
      [300, B],
    ],
  ],
  o: [bowl()],
  p: [
    [
      [0, X],
      [0, D],
    ],
    bowl(),
  ],
  q: [
    bowl(),
    [
      [300, X],
      [300, D],
    ],
  ],
  r: [
    [
      [0, X],
      [0, B],
    ],
    arc(130, X - 130, 130, 130, 180, 52),
  ],
  s: [
    [...arc(150, (X + M) / 2 + 20, 118, (X - M) / 2 - 20, 38, 270), ...arc(150, (M + B) / 2 - 20, 128, (M - B) / 2 - 20 + 10, 90, -148)].filter(
      (p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1],
    ),
  ],
  t: [
    [
      [60, 624],
      [60, 160],
    ],
    [...arc(150, 160, 90, 116, 180, 270), [196, 50]],
    [
      [-12, X],
      [176, X],
    ],
  ],
  u: [
    [
      [0, X],
      [0, 194],
    ],
    arc(150, 194, 150, 150, 180, 360),
    [
      [300, X],
      [300, B],
    ],
  ],
  v: [
    [
      [0, X],
      [125, B],
      [250, X],
    ],
  ],
  w: [
    [
      [0, X],
      [100, B],
      [200, X],
      [300, B],
      [400, X],
    ],
  ],
  x: [
    [
      [0, X],
      [250, B],
    ],
    [
      [0, B],
      [250, X],
    ],
  ],
  y: [
    [
      [0, X],
      [125, 70],
    ],
    [
      [250, X],
      [60, D],
    ],
  ],
  z: [
    [
      [0, X],
      [250, X],
      [0, B],
      [250, B],
    ],
  ],
};
lower['ı'] = [
  [
    [0, X],
    [0, B],
  ],
]; // i không chấm: nền cho các chữ có dấu
lower['đ'] = [
  ...lower.d,
  [
    [190, 640],
    [392, 640],
  ],
];

// ── Chữ hoa ────────────────────────────────────────────────────────
const capH = C - B;
const upper = {
  A: [
    [
      [0, B],
      [150, C],
      [300, B],
    ],
    [
      [58, 232],
      [242, 232],
    ],
  ],
  B: [
    [
      [0, B],
      [0, C],
    ],
    [[0, C], [120, C], ...arc(120, C - 168, 110, 168, 90, -90), [0, C - 336]],
    [[0, C - 336], [130, C - 336], ...arc(130, B + 150, 120, 150, 90, -90), [0, B]],
  ],
  C: [arc(170, (B + C) / 2, 170, capH / 2, 42, 318)],
  D: [[[0, B], [0, C], [100, C], ...arc(100, (B + C) / 2, 190, capH / 2, 90, -90), [0, B]]],
  E: [
    [
      [0, B],
      [0, C],
    ],
    [
      [0, C],
      [250, C],
    ],
    [
      [0, 366],
      [210, 366],
    ],
    [
      [0, B],
      [262, B],
    ],
  ],
  F: [
    [
      [0, B],
      [0, C],
    ],
    [
      [0, C],
      [250, C],
    ],
    [
      [0, 366],
      [210, 366],
    ],
  ],
  G: [
    arc(180, (B + C) / 2, 180, capH / 2, 42, 356),
    [
      [356, 330],
      [196, 330],
    ],
  ],
  H: [
    [
      [0, B],
      [0, C],
    ],
    [
      [300, B],
      [300, C],
    ],
    [
      [0, 356],
      [300, 356],
    ],
  ],
  I: [
    [
      [0, B],
      [0, C],
    ],
  ],
  J: [
    [
      [150, C],
      [150, 150],
    ],
    arc(70, 150, 80, 106, 0, -170),
  ],
  K: [
    [
      [0, B],
      [0, C],
    ],
    [
      [280, C],
      [0, 290],
    ],
    [
      [100, 372],
      [290, B],
    ],
  ],
  L: [
    [
      [0, C],
      [0, B],
      [250, B],
    ],
  ],
  M: [
    [
      [0, B],
      [0, C],
      [180, 160],
      [360, C],
      [360, B],
    ],
  ],
  N: [
    [
      [0, B],
      [0, C],
      [300, B],
      [300, C],
    ],
  ],
  O: [ring(190, (B + C) / 2, 190, capH / 2)],
  P: [
    [
      [0, B],
      [0, C],
    ],
    [[0, C], [120, C], ...arc(120, C - 170, 120, 170, 90, -90), [0, C - 340]],
  ],
  Q: [
    ring(190, (B + C) / 2, 190, capH / 2),
    [
      [220, 150],
      [360, -50],
    ],
  ],
  R: [
    [
      [0, B],
      [0, C],
    ],
    [[0, C], [120, C], ...arc(120, C - 170, 120, 170, 90, -90), [0, C - 340]],
    [
      [130, C - 340],
      [300, B],
    ],
  ],
  S: [
    [...arc(170, (C + 350) / 2 + 6, 128, (C - 350) / 2 - 6 + 4, 36, 270), ...arc(170, (350 + B) / 2 - 6, 142, (350 - B) / 2 - 6 + 4, 90, -150)].filter(
      (p, i, arr) => i === 0 || p[0] !== arr[i - 1][0] || p[1] !== arr[i - 1][1],
    ),
  ],
  T: [
    [
      [0, C],
      [300, C],
    ],
    [
      [150, C],
      [150, B],
    ],
  ],
  U: [
    [
      [0, C],
      [0, 200],
    ],
    arc(150, 200, 150, 156, 180, 360),
    [
      [300, 200],
      [300, C],
    ],
  ],
  V: [
    [
      [0, C],
      [150, B],
      [300, C],
    ],
  ],
  W: [
    [
      [0, C],
      [105, B],
      [210, C],
      [315, B],
      [420, C],
    ],
  ],
  X: [
    [
      [0, C],
      [290, B],
    ],
    [
      [0, B],
      [290, C],
    ],
  ],
  Y: [
    [
      [0, C],
      [150, 330],
      [300, C],
    ],
    [
      [150, 330],
      [150, B],
    ],
  ],
  Z: [
    [
      [0, C],
      [290, C],
      [0, B],
      [290, B],
    ],
  ],
};
upper['Đ'] = [
  ...upper.D,
  [
    [-70, 356],
    [70, 356],
  ],
];
// Chữ hoa rộng hơn một chút để cân với chữ thường và nét bút bản rộng
for (const k of Object.keys(upper)) upper[k] = upper[k].map((s) => mapStroke(s, ([x, y]) => [x * 1.16, y]));

// ── Chữ số ─────────────────────────────────────────────────────────
const six = [arc(260, 200, 260, 456, 180, 98), ring(150, 200, 150, 156)];
const digits = {
  0: [ring(150, (B + C) / 2, 150, capH / 2)],
  1: [
    [
      [0, 520],
      [118, C],
      [118, B],
    ],
  ],
  2: [[...arc(150, 500, 140, 156, 160, -28), [0, B], [300, B]]],
  3: [arc(150, 504, 132, 152, 150, -92), arc(150, 204, 152, 156, 92, -152)],
  4: [
    [
      [236, B],
      [236, C],
      [0, 210],
      [310, 210],
    ],
  ],
  5: [
    [
      [262, C],
      [34, C],
      [10, 350],
    ],
    arc(150, 202, 150, 158, 128, -150),
  ],
  6: six,
  7: [
    [
      [0, C],
      [284, C],
      [90, B],
    ],
  ],
  8: [ring(150, 503, 122, 153), ring(150, 197, 148, 153)],
  9: rot180(six, 150, (B + C) / 2),
};

// ── Dấu câu và ký hiệu ─────────────────────────────────────────────
const punct = {
  ' ': [],
  '.': [round(0, B + 4)],
  ',': [
    withPen(
      [
        [0, B + 12],
        [-34, -80],
      ],
      22,
    ),
  ],
  ':': [round(0, B + 4), round(0, 340)],
  ';': [
    withPen(
      [
        [0, B + 12],
        [-34, -80],
      ],
      22,
    ),
    round(0, 340),
  ],
  '!': [
    [
      [0, C],
      [0, 230],
    ],
    round(0, B + 4),
  ],
  '?': [[...arc(130, 500, 130, 156, 162, -70), [130, 300], [130, 236]], round(130, B + 4)],
  '-': [
    [
      [0, 290],
      [170, 290],
    ],
  ],
  '–': [
    [
      [0, 290],
      [300, 290],
    ],
  ],
  '—': [
    [
      [0, 290],
      [520, 290],
    ],
  ],
  "'": [
    withPen(
      [
        [0, C],
        [-12, 500],
      ],
      19,
    ),
  ],
  '’': [
    withPen(
      [
        [0, C],
        [-12, 500],
      ],
      19,
    ),
  ],
  '‘': [
    withPen(
      [
        [-12, C],
        [0, 500],
      ],
      19,
    ),
  ],
  '"': [
    withPen(
      [
        [0, C],
        [-10, 500],
      ],
      19,
    ),
    withPen(
      [
        [60, C],
        [50, 500],
      ],
      19,
    ),
  ],
  '“': [
    withPen(
      [
        [-8, C],
        [4, 500],
      ],
      19,
    ),
    withPen(
      [
        [52, C],
        [64, 500],
      ],
      19,
    ),
  ],
  '”': [
    withPen(
      [
        [0, C],
        [-12, 500],
      ],
      19,
    ),
    withPen(
      [
        [60, C],
        [48, 500],
      ],
      19,
    ),
  ],
  '(': [arc(330, 300, 230, 820, 148, 212, 8)],
  ')': [arc(-30, 300, 230, 820, 32, -32, 8)],
  '[': [
    [
      [110, 760],
      [0, 760],
      [0, -150],
      [110, -150],
    ],
  ],
  ']': [
    [
      [0, 760],
      [110, 760],
      [110, -150],
      [0, -150],
    ],
  ],
  '/': [
    [
      [0, -50],
      [230, 690],
    ],
  ],
  '&': [
    [
      [330, B],
      [56, 340],
    ],
    ring(150, 506, 98, 128),
    arc(150, 190, 152, 146, 72, 336),
  ],
  '%': [
    ring(80, 560, 70, 96),
    ring(300, 160, 70, 96),
    [
      [300, C + 10],
      [86, B - 10],
    ],
  ],
  '+': [
    [
      [150, 520],
      [150, 140],
    ],
    [
      [-40, 330],
      [340, 330],
    ],
  ],
  '=': [
    [
      [0, 420],
      [300, 420],
    ],
    [
      [0, 240],
      [300, 240],
    ],
  ],
  '×': [
    [
      [20, 480],
      [280, 180],
    ],
    [
      [20, 180],
      [280, 480],
    ],
  ],
  '÷': [
    [
      [0, 330],
      [300, 330],
    ],
    round(150, 480),
    round(150, 180),
  ],
  '·': [round(0, 300, 26)],
  '…': [round(0, B + 4), round(150, B + 4), round(300, B + 4)],
  '°': [ring(0, 560, 52, 62)],
  '≈': [
    [
      [0, 400],
      [60, 440],
      [140, 380],
      [200, 420],
    ],
    [
      [0, 270],
      [60, 310],
      [140, 250],
      [200, 290],
    ],
  ],
  '≤': [
    [
      [250, 560],
      [0, 420],
      [250, 280],
    ],
    [
      [0, 160],
      [250, 160],
    ],
  ],
  '≥': [
    [
      [0, 560],
      [250, 420],
      [0, 280],
    ],
    [
      [0, 160],
      [250, 160],
    ],
  ],
  '→': [
    [
      [0, 330],
      [330, 330],
    ],
    [
      [210, 450],
      [330, 330],
      [210, 210],
    ],
  ],
  _: [
    [
      [0, -90],
      [400, -90],
    ],
  ],
  '*': [
    [
      [0, 560],
      [0, 380],
    ],
    [
      [-70, 520],
      [70, 420],
    ],
    [
      [-70, 420],
      [70, 520],
    ],
  ],
  '#': [
    [
      [60, 600],
      [20, 100],
    ],
    [
      [240, 600],
      [200, 100],
    ],
    [
      [-20, 440],
      [300, 440],
    ],
    [
      [-30, 260],
      [290, 260],
    ],
  ],
  '@': [
    ring(180, 300, 200, 250),
    ring(190, 300, 66, 84),
    [
      [256, 360],
      [256, 250],
      [320, 240],
      [330, 330],
    ],
  ],
  '|': [
    [
      [0, 760],
      [0, -150],
    ],
  ],
  '<': [
    [
      [250, 520],
      [0, 330],
      [250, 140],
    ],
  ],
  '>': [
    [
      [0, 520],
      [250, 330],
      [0, 140],
    ],
  ],
  $: [],
  '₫': [[[0, 0]]],
};
delete punct.$;
delete punct['₫'];

export const BASE = { ...lower, ...upper, ...digits, ...punct };

// ── Dấu phụ (gốc toạ độ: giữa đáy dấu) ─────────────────────────────
const small = (strokes, r = 21) => strokes.map((s) => withPen(s, r));
const mark = {
  acute: small([
    [
      [-26, 0],
      [34, 98],
    ],
  ]),
  grave: small([
    [
      [-34, 98],
      [26, 0],
    ],
  ]),
  hook: small([[...arc(0, 64, 34, 36, 172, -62, 14), [-2, 10]]]),
  tilde: small([Array.from({ length: 9 }, (_, i) => [-58 + (116 * i) / 8, 46 + 28 * Math.sin((i / 8) * Math.PI * 2 + Math.PI)])]),
  circ: small([
    [
      [-64, 0],
      [0, 88],
      [64, 0],
    ],
  ]),
  breve: small([arc(0, 78, 60, 62, 205, 335, 12)]),
  dotBelow: [dot(0, 0, 0, 28)],
  horn: small(
    [
      [
        [0, 0],
        [54, 40],
        [76, 8],
      ],
    ],
    25,
  ),
};

const TONES = { '': null, '̀': 'grave', '́': 'acute', '̉': 'hook', '̃': 'tilde', '̣': 'dotBelow' };
const VOWELS = {
  a: { base: 'a' },
  ă: { base: 'a', mod: 'breve' },
  â: { base: 'a', mod: 'circ' },
  e: { base: 'e' },
  ê: { base: 'e', mod: 'circ' },
  i: { base: 'ı' },
  o: { base: 'o' },
  ô: { base: 'o', mod: 'circ' },
  ơ: { base: 'o', mod: 'horn' },
  u: { base: 'u' },
  ư: { base: 'u', mod: 'horn' },
  y: { base: 'y' },
};

const shift = (strokes, dx, dy) => strokes.map((s) => mapStroke(s, ([x, y]) => [x + dx, y + dy]));

/**
 * Ghép một nguyên âm có dấu. `capital` chọn chữ hoa. Trả về danh sách nét đã đặt dấu.
 * Dấu thanh nằm bên phải dấu mũ (a + â + sắc), nằm trên dấu á (breve) và nằm giữa chữ ở các trường hợp còn lại.
 */
export function compose(letter, tone, capital) {
  const spec = VOWELS[letter.toLowerCase()];
  const baseKey = capital ? (spec.base === 'ı' ? 'I' : spec.base.toUpperCase()) : spec.base;
  const baseStrokes = BASE[baseKey];
  const xs = baseStrokes.flat().map((p) => p[0]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const top = capital ? C : X;
  const out = [...baseStrokes];
  const core = [...baseStrokes]; // phần dùng để đo khoảng cách chữ: chữ nền cộng sừng (sừng nhô ra bên phải)
  const ty = top + 104; // đáy dấu (xương), cách đỉnh chữ một khe thoáng
  if (spec.mod === 'circ') {
    out.push(...shift(mark.circ, cx - (tone && tone !== 'dotBelow' ? 34 : 0), ty));
  } else if (spec.mod === 'breve') {
    out.push(...shift(mark.breve, cx, ty - 14));
  } else if (spec.mod === 'horn') {
    // Chữ o tròn nên sừng phải nhô hẳn ra ngoài vành chữ (trước đây đặt lọt vào trong nét nên gần như không thấy)
    const isO = baseKey === 'o' || baseKey === 'O';
    const hornX = isO ? Math.max(...xs) + 10 : Math.max(...xs);
    const hornY = isO ? top - 78 : top - 70;
    const horn = shift(mark.horn, hornX - 12, hornY);
    out.push(...horn);
    core.push(...horn);
  }
  if (tone && tone !== 'dotBelow') {
    const m = mark[tone];
    if (spec.mod === 'circ') out.push(...shift(m, cx + 62, ty + 34));
    else if (spec.mod === 'breve') out.push(...shift(m, cx, ty + 80));
    else out.push(...shift(m, cx, ty));
  }
  if (tone === 'dotBelow') out.push(...shift(mark.dotBelow, cx - (spec.mod === 'horn' ? 20 : 0), -70));
  return { strokes: out, core };
}

export const VIET_VOWELS = Object.keys(VOWELS);
export const VIET_TONES = Object.keys(TONES);
export const toneName = (t) => TONES[t];
