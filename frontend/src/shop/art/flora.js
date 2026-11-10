// Hình trang trí vẽ bằng SVG cho trang chủ: cành cà phê có quả chín, cành trà "một tôm hai lá" và con dấu ngày rang.
// Cùng lối với biểu tượng và hình sản phẩm: nét mực nâu, mảng màu phẳng, một lớp màu in lệch phía sau.
// Các lớp CSS `fl-*` (nét vẽ ra dần, lá nở ra) nằm ở styles/home.css.

const INK = '#2b1f17';
const f = (n) => +n.toFixed(1);
let counter = 0;

// Điểm và hướng tiếp tuyến của đường cong Bezier bậc ba
const bez = ([p0, p1, p2, p3], t) => {
  const u = 1 - t;
  const at = (i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
  const dt = (i) => 3 * u * u * (p1[i] - p0[i]) + 6 * u * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i]);
  return { x: at(0), y: at(1), angle: (Math.atan2(dt(1), dt(0)) * 180) / Math.PI };
};

/** Lá nhọn hai đầu, gốc ở (0, 0), mũi hướng lên. */
const leafD = (len, wid) =>
  `M0 0C${f(-wid)} ${f(-len * 0.28)} ${f(-wid * 0.85)} ${f(-len * 0.78)} 0 ${f(-len)}C${f(wid * 0.85)} ${f(-len * 0.78)} ${f(wid)} ${f(-len * 0.28)} 0 0Z`;

/** Một chiếc lá đặt tại (x, y), hướng theo góc `dir` (độ, 0 là sang phải), `i` là thứ tự để nở ra lần lượt. */
function leaf(x, y, dir, len, wid, i) {
  const d = leafD(len, wid);
  const rotate = f(dir + 90);
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${rotate})"><g class="fl-pop" style="--i:${i}">
    <path class="fl-reg" d="${d}" transform="translate(4 3)"/>
    <path class="fl-leaf" d="${d}" stroke="${INK}" stroke-width="2.600" stroke-linejoin="round"/>
    <path d="M0 -4L0 ${f(-len * 0.86)}" stroke="#faf6ec" stroke-opacity=".8" stroke-width="2.200" stroke-linecap="round"/>
  </g></g>`;
}

/** Chùm quả cà phê chín treo ở điểm (x, y) về phía `side` (1 hoặc -1) của thân. */
function cherries(x, y, angle, side, i) {
  const a = ((angle + 90 * side) * Math.PI) / 180;
  const nx = Math.cos(a);
  const ny = Math.sin(a);
  const tx = Math.cos((angle * Math.PI) / 180);
  const ty = Math.sin((angle * Math.PI) / 180);
  const at = (k, m) => [x + nx * k + tx * m, y + ny * k + ty * m];
  const pts = [at(17, -2), at(29, 11), at(15, 17)];
  return `<g class="fl-pop" style="--i:${i}">
    ${pts.map(([cx, cy]) => `<path d="M${f(x)} ${f(y)}L${f(cx)} ${f(cy)}" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/>`).join('')}
    ${pts.map(([cx, cy]) => `<circle class="fl-reg2" cx="${f(cx + 3.5)}" cy="${f(cy + 3)}" r="8.500"/>`).join('')}
    ${pts.map(([cx, cy]) => `<circle class="fl-cherry" cx="${f(cx)}" cy="${f(cy)}" r="8.500" stroke="${INK}" stroke-width="2.600"/><path d="M${f(cx - 4)} ${f(cy - 1)}a4.800 4.800 0 0 1 3.500-3.600" stroke="#faf6ec" stroke-opacity=".85" stroke-width="2" fill="none" stroke-linecap="round"/>`).join('')}
  </g>`;
}

/** Cành cà phê: thân vẽ ra dần, lá nở từng đôi, hai chùm quả chín. Khung 260 x 360. */
export function coffeeBranch() {
  const curve = [
    [34, 352],
    [74, 252],
    [124, 150],
    [218, 38],
  ];
  const marks = [0.2, 0.38, 0.56, 0.74];
  let n = 0;
  const leaves = [];
  marks.forEach((t, k) => {
    const p = bez(curve, t);
    const len = 74 - k * 8;
    const wid = 26 - k * 2;
    leaves.push(leaf(p.x, p.y, p.angle - 62, len, wid, n++));
    leaves.push(leaf(p.x, p.y, p.angle + 62, len, wid, n++));
  });
  const tip = bez(curve, 1);
  leaves.push(leaf(tip.x, tip.y, tip.angle, 58, 20, n++));
  const c1 = bez(curve, 0.3);
  const c2 = bez(curve, 0.47);
  return `<svg class="fl fl-coffee" viewBox="0 0 260 360" aria-hidden="true" focusable="false">
    <path class="fl-stem" d="M34 352C74 252 124 150 218 38" pathLength="1" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"/>
    ${leaves.join('')}
    ${cherries(c1.x, c1.y, c1.angle, 1, n++)}
    ${cherries(c2.x, c2.y, c2.angle, -1, n++)}
  </svg>`;
}

/** Cành trà: một tôm (búp) hai lá ở ngọn, thêm hai lá già phía dưới. Khung 200 x 340. */
export function teaSprig() {
  const curve = [
    [30, 332],
    [46, 240],
    [80, 150],
    [128, 56],
  ];
  const tip = bez(curve, 1);
  const lowA = bez(curve, 0.42);
  const lowB = bez(curve, 0.66);
  const near = bez(curve, 0.9);
  let n = 0;
  return `<svg class="fl fl-tea" viewBox="0 0 200 340" aria-hidden="true" focusable="false">
    <path class="fl-stem" d="M30 332C46 240 80 150 128 56" pathLength="1" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"/>
    ${leaf(lowA.x, lowA.y, lowA.angle - 70, 78, 30, n++)}
    ${leaf(lowB.x, lowB.y, lowB.angle + 66, 70, 27, n++)}
    ${leaf(near.x, near.y, near.angle - 40, 56, 22, n++)}
    ${leaf(near.x, near.y, near.angle + 40, 56, 22, n++)}
    ${leaf(tip.x, tip.y, tip.angle, 50, 11, n++)}
  </svg>`;
}

/** Con dấu tròn: chữ chạy quanh viền, giữa là ngày làm mẻ. `date` dạng "06.10". */
export function stampSeal(date) {
  const id = `sr${++counter}`;
  const text = 'LÁCH TÁCH · RANG XAY & SAO TAY · THEO MẺ NHỎ · IN NGÀY · ';
  return `<svg class="fl-stamp" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <defs><path id="${id}" d="M100 100m-70 0a70 70 0 1 1 140 0a70 70 0 1 1-140 0"/></defs>
    <circle cx="100" cy="100" r="95" fill="none" stroke="currentColor" stroke-width="4"/>
    <circle cx="100" cy="100" r="86" fill="none" stroke="currentColor" stroke-width="1.600"/>
    <text class="fl-ring" fill="currentColor"><textPath href="#${id}" textLength="436" lengthAdjust="spacing">${text}</textPath></text>
    <circle cx="100" cy="100" r="52" fill="none" stroke="currentColor" stroke-width="2.600"/>
    <text class="fl-mid-s" x="100" y="80" text-anchor="middle" fill="currentColor">NGÀY LÀM</text>
    <text class="fl-mid-b" x="100" y="116" text-anchor="middle" fill="currentColor">${date}</text>
    <g transform="translate(100 132) rotate(18)"><path d="M0 -10C5 -7 8.500 -3 8.500 1.500C8.500 7 4 11 0 11C-4 11 -8.500 7 -8.500 1.500C-8.500 -3 -5 -7 0 -10Z" fill="currentColor"/><path d="M0 -10C2 -3 -3 2 0 11" stroke="#f3ecdd" stroke-width="1.800" fill="none" stroke-linecap="round"/></g>
  </svg>`;
}
