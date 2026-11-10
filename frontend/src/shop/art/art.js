// Hình minh họa sản phẩm vẽ bằng SVG theo lối in tem: nét mực nâu, mảng màu phẳng, gạch chéo như khắc, và một lớp màu
// in lệch phía sau thay cho bóng đổ mờ (cùng quy tắc với bộ biểu tượng, xem icons.js).
// Không dùng ảnh ngoài nên trang chạy được khi không có mạng. Mỗi hàm vẽ trong khung 400 x 400; khung nhìn cắt sát (34, 56, 332 x 332) để sản phẩm lớn hơn trong ô.
//
// Chiều sâu có bốn nguồn, giống nhau ở mọi hình:
//   1. Mặt sàn: một đường chân trời và vài vạch ngang thưa dần, sản phẩm đứng trên sàn có bóng chạm đất.
//   2. Khối: hộp có mặt trước, mặt hông và mặt trên; lon, hũ, tách là hình trụ có mặt elip phía trên.
//   3. Ánh sáng từ trên trái: vệt sáng bên trái, dải tối và gạch chéo bên phải, lớp màu in lệch xuống phải.
//   4. Lớp: sàn (sau), sản phẩm (giữa), hạt và lá rơi (trước) trôi lệch nhau khi con trỏ di chuyển (xem motion.css).
//
// Các nhóm có class `fx` là bộ phận chuyển động khi rê chuột vào ô sản phẩm (xem styles/motion.css):
// hạt cà phê nảy hoặc tung ra khỏi túi, hơi nước bốc lên, nắp hộp mở, giọt cà phê rơi qua phin… Gốc xoay
// (transform-origin) ghi ngay trên từng nhóm, tính theo toạ độ của khung 400 x 400.

let counter = 0;
const uid = (prefix) => `${prefix}${++counter}`;

const C = {
  ink: '#2b1f17',
  paper: '#f3ecdd',
  card: '#faf6ec',
  kraft: '#c8ab82',
  kraftDeep: '#a98b60',
  clay: '#a8472f',
  clayDeep: '#82341f',
  claySoft: '#efd3c3',
  honey: '#d49b35',
  leaf: '#466741',
  leafDeep: '#2f4a31',
  leafMid: '#6f8f63',
  sage: '#a9bc9a',
  sageSoft: '#d8dec4',
  bean: '#4a2f20',
  espresso: '#3a281d',
  steel: '#bdb9ad',
  steelDeep: '#8f8b80',
  porcelain: '#f6f1e4',
  lotus: '#e3a08e',
};

const INK = C.ink;
const FLOOR_Y = 318;
const origin = (x, y) => `style="transform-origin:${x}px ${y}px"`;
const stamp = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Nét mực quanh một hình. */
const line = (w = 3.5) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

/** Gói một nhóm hình vào một lớp thị sai: `b` sau, `m` giữa, `f` trước. */
const layer = (k, body) => `<g class="lyr lyr-${k}">${body}</g>`;

/** Phủ một hình chữ nhật màu lên trong phạm vi một đường viền (để tô sáng hoặc làm tối một phần khối). */
function overlay(clipD, x, y, w, h, fill, opacity) {
  const id = uid('cl');
  return `<clipPath id="${id}"><path d="${clipD}"/></clipPath><rect clip-path="url(#${id})" x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" opacity="${opacity}"/>`;
}

/** Gạch chéo kiểu khắc trong vùng chữ nhật [x, y, w, h], cắt theo hình `clipD`. */
function hatch(clipD, [x, y, w, h], { gap = 8, opacity = 0.3, width = 2.2 } = {}) {
  const id = uid('sh');
  let lines = '';
  for (let k = 0; k < w + h; k += gap) lines += `M${x + Math.max(0, k - h)} ${y + Math.min(h, k)}L${x + Math.min(w, k)} ${y + Math.max(0, k - w)}`;
  return `<clipPath id="${id}"><path d="${clipD}"/></clipPath><path clip-path="url(#${id})" d="${lines}" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}" fill="none"/>`;
}

/** Lớp màu in lệch phía sau một hình (thay cho bóng đổ). */
const reg = (d, color, dx = 9, dy = 8) => `<path d="${d}" fill="${color}" transform="translate(${dx} ${dy})"/>`;

/** Một mặt phẳng: màu nền, nét mực. */
const face = (d, fill, w = 3.5) => `<path d="${d}" fill="${fill}" ${line(w)}/>`;

/** Mặt sàn: đường chân trời và các vạch ngang thưa dần xuống phía trước. */
const floor = () => `
  <g class="lyr lyr-floor">
    <rect x="-90" y="${FLOOR_Y}" width="580" height="200" fill="${INK}" opacity="0.075"/>
    <path d="M-90 ${FLOOR_Y}H490" stroke="${INK}" stroke-width="2.600" opacity="0.5"/>
    <path d="M-90 340H490" stroke="${INK}" stroke-width="2.200" opacity="0.17"/>
    <path d="M-90 364H490" stroke="${INK}" stroke-width="2.200" opacity="0.12"/>
    <path d="M-90 394H490" stroke="${INK}" stroke-width="2.200" opacity="0.08"/>
  </g>`;

/** Bóng chạm đất: hai vệt elip chồng, một đậm một nhạt. */
const contact = (cx = 200, cy = 338, rx = 110) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="12" fill="${INK}" opacity="0.14"/><ellipse cx="${cx}" cy="${cy - 1}" rx="${(rx * 0.6).toFixed(0)}" ry="6.500" fill="${INK}" opacity="0.2"/>`;

/** Hơi nước: ba vệt cong bốc lên, chỉ hiện khi rê chuột. */
const steam = (x, y, color = C.clay) => `
  <g class="fx fx-steam" ${origin(x, y)} fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" opacity="0">
    <path class="fx-wisp" d="M${x - 14} ${y} C${x - 30} ${y - 14} ${x} ${y - 26} ${x - 14} ${y - 42}"/>
    <path class="fx-wisp" style="animation-delay:.25s" d="M${x} ${y + 4} C${x - 16} ${y - 12} ${x + 14} ${y - 24} ${x} ${y - 40}"/>
    <path class="fx-wisp" style="animation-delay:.5s" d="M${x + 14} ${y} C${x} ${y - 14} ${x + 28} ${y - 26} ${x + 14} ${y - 42}"/>
  </g>`;

/** Lá: hình lá nhọn hai đầu, gân giữa là vệt sáng. */
function leaf(x, y, size, rotate, fill, cls = '') {
  const s = size / 60;
  return `<g class="${cls}" ${origin(x, y)}><g transform="translate(${x} ${y}) rotate(${rotate}) scale(${s})"><path d="M0 0 C-30 -18 -30 -48 0 -66 C30 -48 30 -18 0 0Z" fill="${fill}" stroke="${INK}" stroke-width="${(3.4 / s).toFixed(2)}" stroke-linejoin="round"/><path d="M0 -6 L0 -54" stroke="${C.card}" stroke-opacity="0.75" stroke-width="${(2.6 / s).toFixed(2)}" stroke-linecap="round"/></g></g>`;
}

/** Hạt cà phê rơi lẻ. */
const bean = (x, y, rx, rot, fill, cls = '', delay = 0) =>
  `<g class="fx fx-hop ${cls}" style="animation-delay:${delay}s;transform-origin:${x}px ${y}px"><g transform="rotate(${rot} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${(rx * 0.64).toFixed(1)}" fill="${fill}" ${line(3)}/><path d="M${x - rx * 0.8} ${y} Q${x} ${y - rx * 0.28} ${x + rx * 0.8} ${y}" stroke="${C.card}" stroke-opacity="0.8" stroke-width="2.400" fill="none" stroke-linecap="round"/></g></g>`;

/** Hạt tung ra khỏi túi khi rê chuột: bay lên rồi rơi xuống sàn, mỗi hạt một đường. */
const spill = (x, y, items, fill) =>
  items
    .map(
      ([dx, dy, rot, delay], i) =>
        `<g class="fx fx-spill" style="--dx:${dx}px;--dy:${dy}px;--rt:${rot}deg;animation-delay:${delay}s;transform-origin:${x + i * 10}px ${y}px"><ellipse cx="${x + i * 10}" cy="${y}" rx="11" ry="7" fill="${fill}" ${line(2.8)} transform="rotate(-30 ${x + i * 10} ${y})"/></g>`,
    )
    .join('');

/** Hạt trên nhãn: hạt có đường rãnh chữ S, nghiêng 24 độ như logo. */
const labelBean = (cx, cy, k = 1, fill = C.bean, crease = C.card) => `
  <g class="fx fx-spin" ${origin(cx, cy)}>
    <g transform="translate(${cx} ${cy}) rotate(24) scale(${k})">
      <ellipse rx="22" ry="31" fill="${fill}" ${line(3)}/>
      <path d="M0 -29 C11 -12 -11 -2 0 8 C5 14 -3 22 0 29" stroke="${crease}" stroke-width="4.200" fill="none" stroke-linecap="round"/>
    </g>
  </g>`;

/** Con dấu ngày rang: ô chữ nhật bo, mực đất nung. */
const dateStamp = (cx, cy, text = `RANG ${stamp()}`, color = C.clay, rotate = -5) => `
  <g transform="translate(${cx} ${cy}) rotate(${rotate})">
    <rect x="-38" y="-10" width="76" height="20" rx="3" fill="${C.card}" stroke="${color}" stroke-width="2.200"/>
    <text class="art-stamp" x="0" y="4.600" text-anchor="middle" fill="${color}">${text}</text>
  </g>`;

/** Hình trụ đứng: thân có đáy cong, dải tối bên phải, vệt sáng bên trái. Mặt trên do hình gọi vẽ thêm. */
function cylinder({ cx, rx, ry, top, bottom, fill, regColor = null, w = 3.5 }) {
  const l = cx - rx;
  const r = cx + rx;
  const d = `M${l} ${top}V${bottom}A${rx} ${ry} 0 0 0 ${r} ${bottom}V${top}Z`;
  const h = bottom - top + ry;
  return {
    d,
    svg: `${regColor ? reg(d, regColor) : ''}<path d="${d}" fill="${fill}"/>${overlay(d, cx + rx * 0.3, top, rx, h, INK, 0.24)}${hatch(d, [cx + rx * 0.3, top, rx * 0.72, h], { opacity: 0.26 })}${overlay(d, l + rx * 0.13, top, rx * 0.1, h, '#fff', 0.4)}<path d="${d}" fill="none" ${line(w)}/>`,
  };
}

/** Hộp có ba mặt: trước, hông phải, trên. (x, y) là góc trên trái của mặt trước; (dx, dy) là độ xiên. */
function box({ x, y, w, h, dx, dy, fill, regColor = null, open = false }) {
  const front = `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  const side = `M${x + w} ${y}L${x + w + dx} ${y - dy}V${y + h - dy}L${x + w} ${y + h}Z`;
  const top = `M${x} ${y}L${x + dx} ${y - dy}H${x + w + dx}L${x + w} ${y}Z`;
  const union = `M${x} ${y}L${x + dx} ${y - dy}H${x + w + dx}V${y + h - dy}L${x + w} ${y + h}H${x}Z`;
  return {
    front,
    side,
    top,
    back: `${regColor ? reg(union, regColor) : ''}${open ? `<path d="${top}" fill="${INK}" opacity="0.62"/><path d="${top}" fill="none" ${line(3.5)}/>` : ''}`,
    near: `${face(side, fill)}${overlay(side, x + w, y - dy, dx + 2, h + dy, INK, 0.3)}${hatch(side, [x + w, y - dy, dx, h + dy], { opacity: 0.3, gap: 7 })}${face(front, fill)}${overlay(front, x + w * 0.66, y, w * 0.4, h, INK, 0.17)}${hatch(front, [x + w * 0.7, y, w * 0.3, h], { opacity: 0.2 })}${overlay(front, x + 7, y, 7, h, '#fff', 0.34)}${open ? '' : `${face(top, fill)}${overlay(top, x, y - dy, w + dx, dy, '#fff', 0.26)}`}`,
  };
}

// ── Cà phê ────────────────────────────────────────────────────────
const BAG_FRONT = 'M126 120L262 120L268 326Q194 346 120 326Z';
const BAG_SIDE = 'M262 120L298 132L304 314Q292 330 268 326Z';

/** Túi cà phê đứng: mặt trước, hông túi, dải hàn ở miệng có dây thiếc, nhãn giấy có chỗ riêng cho từng dòng chữ. */
function bag(c, { withShadow = true, withSteam = true, loose = true, withSpill = true } = {}) {
  const crimp = Array.from({ length: 12 }, (_, i) => `M${132 + i * 11} 98V116`).join('');
  return `
    ${withShadow ? contact(206, 338, 112) : ''}
    ${layer(
      'm',
      `<g class="fx fx-bag" ${origin(200, 340)}>
      ${reg(`${BAG_FRONT} ${BAG_SIDE} M126 96H262L298 108V132L262 120V96Z`, c.reg)}
      ${face(BAG_SIDE, c.body)}${overlay(BAG_SIDE, 262, 108, 42, 230, INK, 0.34)}${hatch(BAG_SIDE, [262, 120, 42, 210], { opacity: 0.32, gap: 7 })}
      ${face(BAG_FRONT, c.body)}${overlay(BAG_FRONT, 222, 118, 50, 232, INK, c.shade ?? 0.2)}${hatch(BAG_FRONT, [226, 120, 44, 210], { opacity: c.hatch ?? 0.22 })}${overlay(BAG_FRONT, 134, 122, 9, 200, '#fff', 0.26)}
      <path d="M262 96L298 108V132L262 120Z" fill="${c.top}" ${line(3.5)}/>${overlay('M262 96L298 108V132L262 120Z', 262, 96, 38, 40, INK, 0.3)}
      <path d="M126 96H262V120H126Z" fill="${c.top}" ${line(3.5)}/>
      <path d="${crimp}" stroke="${C.card}" stroke-opacity="0.45" stroke-width="2.200" stroke-linecap="round"/>
      <path d="M120 108H268" ${line(5.5)}/><circle cx="120" cy="108" r="4" fill="${C.honey}" ${line(2.5)}/><circle cx="268" cy="108" r="4" fill="${C.honey}" ${line(2.5)}/>
      <rect x="142" y="150" width="104" height="152" rx="4" fill="${c.label}" ${line(3.2)}/>
      <path d="M152 164H236" stroke="${c.accent}" stroke-width="4" stroke-linecap="round"/>
      ${labelBean(194, 202, 0.78, c.bean)}
      <text class="art-name" x="194" y="248" text-anchor="middle" fill="${INK}">${c.name}</text>
      <text class="art-place" x="194" y="265" text-anchor="middle" fill="${C.clay}">${c.place}</text>
      ${dateStamp(194, 286, undefined, C.clay, -4)}
    </g>`,
    )}
    ${
      withSpill
        ? layer(
            'f',
            spill(
              186,
              96,
              [
                [-76, 238, -240, 0],
                [8, 244, 180, 0.35],
                [78, 236, 260, 0.7],
              ],
              c.bean,
            ),
          )
        : ''
    }
    ${loose ? layer('f', `${bean(84, 338, 15, -20, c.bean)}${bean(326, 342, 15, 25, c.bean, '', 0.18)}${bean(346, 322, 14, -50, c.bean, '', 0.36)}`) : ''}
    ${withSteam ? steam(196, 82, c.reg) : ''}`;
}

const BAGS = {
  robusta: {
    body: C.espresso,
    top: C.ink,
    label: C.card,
    accent: C.honey,
    reg: C.clay,
    bean: C.bean,
    name: 'ROBUSTA',
    place: 'Buôn Ma Thuột',
    shade: 0.3,
    hatch: 0.34,
  },
  arabica: { body: C.kraft, top: C.kraftDeep, label: C.card, accent: C.leaf, reg: C.leaf, bean: C.bean, name: 'ARABICA', place: 'Cầu Đất' },
  blend: { body: C.clay, top: C.clayDeep, label: C.card, accent: C.honey, reg: C.honey, bean: C.bean, name: 'PHIN', place: 'Sài Gòn', shade: 0.26, hatch: 0.3 },
};

/** Cốc cà phê túi lọc: hộp xanh lá đứng phía sau, cốc sứ phía trước có túi lọc treo trên miệng và giọt rơi. */
const dripBox = () => {
  const b = box({ x: 70, y: 124, w: 126, h: 200, dx: 36, dy: 14, fill: C.leafDeep, regColor: C.clay });
  return `
  ${contact(170, 338, 120)}
  ${layer(
    'm',
    `${b.back}${b.near}
    <g transform="translate(-14 0)">
    <rect x="98" y="154" width="98" height="142" rx="4" fill="${C.card}" ${line(3.2)}/>
    <path d="M108 168H186" stroke="${C.honey}" stroke-width="4" stroke-linecap="round"/>
    ${labelBean(147, 204, 0.7)}
    <text class="art-name" x="147" y="248" text-anchor="middle" fill="${INK}">TÚI LỌC</text>
    <text class="art-place" x="147" y="264" text-anchor="middle" fill="${C.clay}">hộp 10 túi</text>
    ${dateStamp(147, 284, undefined, C.clay, -4)}
    <g class="fx fx-cup" ${origin(292, 332)}>
      ${reg('M232 268H352V292Q352 336 292 336Q232 336 232 292Z', C.clay, 8, 7)}
      <path d="M232 268H352V292Q352 336 292 336Q232 336 232 292Z" fill="${C.porcelain}"/>
      ${overlay('M232 268H352V292Q352 336 292 336Q232 336 232 292Z', 306, 268, 50, 72, INK, 0.2)}
      ${hatch('M232 268H352V292Q352 336 292 336Q232 336 232 292Z', [312, 270, 42, 66], { opacity: 0.26 })}
      ${overlay('M232 268H352V292Q352 336 292 336Q232 336 232 292Z', 242, 272, 7, 40, '#fff', 0.55)}
      <path d="M232 268H352V292Q352 336 292 336Q232 336 232 292Z" fill="none" ${line(3.8)}/>
      <path d="M352 282h12a16 16 0 0 1 0 34h-14" fill="none" ${line(5.5)}/>
      <ellipse cx="292" cy="268" rx="60" ry="11" fill="${C.bean}" ${line(3.8)}/>
      <ellipse cx="280" cy="266" rx="20" ry="3.200" fill="${C.card}" opacity="0.28"/>
    </g>
    <g class="fx fx-dripbag" ${origin(292, 252)}>
      <path d="M244 244H340L328 298H256Z" fill="${C.kraft}" ${line(3.5)}/>
      <path d="M244 244H340L338 256H246Z" fill="${C.kraftDeep}" opacity="0.6"/>
      <rect x="226" y="236" width="132" height="12" rx="5" fill="${C.kraftDeep}" ${line(3.5)}/>
      <path d="M262 266H322" stroke="${C.card}" stroke-width="3" stroke-linecap="round" stroke-opacity="0.7"/>
    </g>
    <g class="fx fx-drip" ${origin(292, 304)}><path d="M292 302c-4 6-6 9-6 12a6 6 0 0 0 12 0c0-3-2-6-6-12Z" fill="${C.bean}" ${line(2.5)}/></g></g>`,
  )}
  ${layer('f', `${bean(70, 340, 14, -24, C.bean, '', 0.1)}${leaf(358, 346, 40, 62, C.leafMid, 'fx fx-float fx-d2')}`)}
  ${steam(278, 226, C.leaf)}`;
};

// ── Trà ───────────────────────────────────────────────────────────
/** Lon trà: hình trụ có nắp rộng hơn thân, dải nhãn quấn quanh (chữ ở trên, lá ở dưới, không chồng nhau). */
const teaTin = ({ withShadow = true, withSteam = true, loose = true } = {}) => {
  const body = cylinder({ cx: 200, rx: 70, ry: 16, top: 164, bottom: 324, fill: C.leaf, regColor: C.honey });
  const band = 'M130 196Q200 214 270 196V292Q200 310 130 292Z';
  return `
  ${withShadow ? contact(204, 338, 106) : ''}
  ${layer(
    'm',
    `${body.svg}
    <path d="${band}" fill="${C.card}" ${line(3.2)}/>
    ${overlay(band, 236, 190, 40, 124, INK, 0.1)}
    <path d="M138 210Q200 228 262 210" stroke="${C.honey}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <text class="art-name" x="200" y="244" text-anchor="middle" fill="${INK}">Ô LONG</text>
    ${leaf(200, 292, 36, 0, C.leaf, 'fx fx-sway-s')}
    ${leaf(166, 286, 24, -42, C.leafMid, 'fx fx-float')}
    ${leaf(234, 286, 24, 42, C.leafMid, 'fx fx-float fx-d2')}
    <g class="fx fx-lid" ${origin(130, 168)}>
      <path d="M124 124V166A76 16 0 0 0 276 166V124Z" fill="${C.leafDeep}"/>
      ${overlay('M124 124V166A76 16 0 0 0 276 166V124Z', 206, 120, 74, 70, INK, 0.26)}
      ${hatch('M124 124V166A76 16 0 0 0 276 166V124Z', [210, 124, 66, 64], { opacity: 0.3 })}
      ${overlay('M124 124V166A76 16 0 0 0 276 166V124Z', 134, 124, 8, 50, '#fff', 0.34)}
      <path d="M124 124V166A76 16 0 0 0 276 166V124Z" fill="none" ${line(3.8)}/>
      <path d="M126 146A74 15 0 0 0 274 146" fill="none" stroke="${INK}" stroke-width="2.400" opacity="0.5"/>
      <ellipse cx="200" cy="124" rx="76" ry="16" fill="${C.leafMid}" ${line(3.8)}/>
      <ellipse cx="200" cy="124" rx="52" ry="9.500" fill="none" stroke="${INK}" stroke-width="2.200" opacity="0.4"/>
    </g>`,
  )}
  ${loose ? layer('f', `${leaf(74, 346, 46, -60, C.leafMid, 'fx fx-float fx-d3')}${leaf(336, 346, 50, 70, C.leaf, 'fx fx-float')}${leaf(308, 354, 34, 20, C.sage, 'fx fx-float fx-d2')}`) : ''}
  ${withSteam ? steam(200, 98, C.leaf) : ''}`;
};

/** Hộp trà shan tuyết: hộp giấy có mặt hông, nắp rộng hơn thân, dây lụa kraft và nơ; nhãn ở mặt trước. */
const teaBox = () => {
  const b = box({ x: 98, y: 196, w: 160, h: 130, dx: 46, dy: 16, fill: C.leafDeep, regColor: C.clay });
  const lid = box({ x: 92, y: 158, w: 172, h: 42, dx: 46, dy: 16, fill: C.leaf });
  return `
  ${contact(212, 338, 128)}
  ${layer(
    'm',
    `${b.back}${b.near}
    <path d="M104 320L134 266L154 294L170 274L180 320Z" fill="${C.leafMid}" opacity="0.55"/>
    <rect x="116" y="226" width="124" height="74" rx="4" fill="${C.card}" ${line(3.2)}/>
    <path d="M126 240H230" stroke="${C.honey}" stroke-width="4" stroke-linecap="round"/>
    <text class="art-name" x="178" y="268" text-anchor="middle" fill="${INK}">SHAN TUYẾT</text>
    <text class="art-place" x="178" y="285" text-anchor="middle" fill="${C.clay}">cổ thụ Hà Giang</text>
    <g class="fx fx-lid" ${origin(92, 200)}>
      ${lid.near}
      <path d="M166 158H190V200H166Z" fill="${C.kraft}" ${line(3.2)}/>
      <path d="M166 158L184 142H208L190 158Z" fill="${C.kraftDeep}" ${line(3.2)}/>
      <g class="fx fx-bow" ${origin(190, 150)}>
        <path d="M190 148C146 96 116 130 158 152Z" fill="${C.kraft}" ${line(3.2)}/>
        <path d="M190 148C234 96 264 130 222 152Z" fill="${C.kraft}" ${line(3.2)}/>
        <circle cx="190" cy="150" r="11" fill="${C.kraftDeep}" ${line(3.2)}/>
      </g>
    </g>`,
  )}
  ${layer('f', `${leaf(346, 346, 50, 64, C.leaf, 'fx fx-float')}${leaf(62, 348, 42, -52, C.leafMid, 'fx fx-float fx-d2')}`)}`;
};

/** Túi trà đứng có khóa zip: nhãn tròn có tên ở trên, lá ở dưới, con dấu ngày sao dưới nhãn. */
const POUCH = 'M116 108H284L294 322Q200 346 106 322Z';
const pouchTea = ({ withShadow = true } = {}) => `
  ${withShadow ? contact(204, 338, 108) : ''}
  ${layer(
    'm',
    `<g class="fx fx-bag" ${origin(200, 340)}>
    ${reg(POUCH, C.leaf)}
    ${face(POUCH, C.sage)}${overlay(POUCH, 236, 106, 62, 240, INK, 0.2)}${hatch(POUCH, [240, 110, 56, 220], { opacity: 0.26 })}${overlay(POUCH, 122, 126, 9, 190, '#fff', 0.34)}
    <path d="M116 108H284L286 130H114Z" fill="${C.leaf}" ${line(3.5)}/>
    <path d="M124 119H276" stroke="${C.card}" stroke-opacity="0.55" stroke-width="2.600" stroke-dasharray="3 7" stroke-linecap="round"/>
    <circle cx="200" cy="224" r="64" fill="${C.card}" ${line(3.5)}/>
    <circle cx="200" cy="224" r="55" fill="none" stroke="${C.honey}" stroke-width="2.200"/>
    <text class="art-name art-name-sm" x="200" y="212" text-anchor="middle" fill="${INK}">THÁI NGUYÊN</text>
    ${leaf(200, 268, 38, 0, C.leaf, 'fx fx-sway-s')}
    ${leaf(172, 262, 22, -44, C.leafMid, 'fx fx-float')}
    ${leaf(228, 262, 22, 44, C.leafMid, 'fx fx-float fx-d2')}
    ${dateStamp(200, 306, `SAO ${stamp()}`, C.clay, -4)}
  </g>`,
  )}
  ${layer('f', `${leaf(70, 344, 44, -60, C.leafMid, 'fx fx-float')}${leaf(334, 350, 50, 66, C.leaf, 'fx fx-float fx-d2')}`)}
  ${steam(200, 92, C.leaf)}`;

/** Hũ sứ trà sen: thân kem có vai và miệng elip, cánh sen vẽ men, nắp mở khi rê chuột, nụ sen và lá sen bên cạnh. */
const JAR = 'M146 190C120 206 112 252 126 294C134 318 150 332 166 332H234C250 332 266 318 274 294C288 252 280 206 254 190Z';
const jarLotus = () => `
  ${contact(204, 338, 124)}
  ${layer(
    'b',
    `<path d="M20 338C20 326 44 322 72 322C100 322 126 326 126 338C126 350 100 354 72 354C44 354 20 350 20 338ZM72 338L112 330L112 346Z" fill-rule="evenodd" fill="${C.leaf}" ${line(3.5)}/><path d="M72 338L30 336M72 338L50 350M72 338L96 352" stroke="${C.leafMid}" stroke-width="2.600" stroke-linecap="round"/>`,
  )}
  ${layer(
    'm',
    `${reg(JAR, C.lotus)}
    ${face(JAR, C.porcelain)}${overlay(JAR, 232, 188, 60, 150, INK, 0.16)}${hatch(JAR, [240, 192, 48, 140], { opacity: 0.24 })}${overlay(JAR, 130, 214, 9, 90, '#fff', 0.6)}
    <ellipse cx="200" cy="190" rx="56" ry="11" fill="${C.card}" ${line(3.5)}/><ellipse cx="200" cy="190" rx="38" ry="6.500" fill="${C.paper}" stroke="${INK}" stroke-width="2" opacity="0.7"/>
    <path d="M200 304C170 278 176 246 200 226C224 246 230 278 200 304Z" fill="${C.lotus}" ${line(3)}/>
    <path d="M200 304C164 300 146 270 150 246C180 252 198 276 200 304Z" fill="${C.clay}" ${line(3)}/>
    <path d="M200 304C236 300 254 270 250 246C220 252 202 276 200 304Z" fill="${C.clay}" ${line(3)}/>
    <circle cx="200" cy="272" r="5" fill="${C.honey}" ${line(2.5)}/>
    <g class="fx fx-lid" ${origin(142, 186)}>
      <path d="M140 188Q140 130 200 130Q260 130 260 188Z" fill="${C.porcelain}"/>${overlay('M140 188Q140 130 200 130Q260 130 260 188Z', 226, 130, 40, 60, INK, 0.16)}${overlay('M140 188Q140 130 200 130Q260 130 260 188Z', 152, 144, 8, 34, '#fff', 0.6)}
      <path d="M140 188Q140 130 200 130Q260 130 260 188Z" fill="none" ${line(3.8)}/>
      <ellipse cx="200" cy="188" rx="60" ry="9" fill="${C.card}" ${line(3.2)}/>
      <circle cx="200" cy="124" r="11" fill="${C.clay}" ${line(3.5)}/>
    </g>`,
  )}
  ${layer(
    'f',
    `<g class="fx fx-sway-s" ${origin(328, 338)}>
      <path d="M328 338C306 330 302 304 328 288C354 304 350 330 328 338Z" fill="${C.lotus}" ${line(3.5)}/>
      <path d="M328 338C302 336 292 312 298 296C318 298 328 316 328 338Z" fill="${C.clay}" ${line(3.5)}/>
      <path d="M328 338C354 336 364 312 358 296C338 298 328 316 328 338Z" fill="${C.clay}" ${line(3.5)}/>
    </g>`,
  )}
  ${steam(200, 112, C.clay)}`;

// ── Dụng cụ pha ───────────────────────────────────────────────────
// Mỗi bộ dụng cụ đứng chung trên một khay gỗ tròn: các món chạm vào nhau, che nhau và đổ bóng lên cùng một mặt,
// nên đọc thành một khối thay vì từng món rời. Món nào cũng có bóng chạm khay (`rest`), cùng hướng sáng với phần còn lại.

/** Khay gỗ tròn: mặt trên là elip có vài vòng vân, thành dày `t`, lớp đất nung in lệch phía sau cả khay. */
function tray({ cx = 200, cy = 330, rx = 150, ry = 30, t = 14 } = {}) {
  const l = cx - rx;
  const r = cx + rx;
  const top = `M${l} ${cy}A${rx} ${ry} 0 0 1 ${r} ${cy}A${rx} ${ry} 0 0 1 ${l} ${cy}Z`;
  const side = `M${l} ${cy}V${cy + t}A${rx} ${ry} 0 0 0 ${r} ${cy + t}V${cy}A${rx} ${ry} 0 0 1 ${l} ${cy}Z`;
  const whole = `M${l} ${cy}A${rx} ${ry} 0 0 1 ${r} ${cy}V${cy + t}A${rx} ${ry} 0 0 1 ${l} ${cy + t}Z`;
  const rings = [0.88, 0.64, 0.4]
    .map(
      (k, i) =>
        `<ellipse cx="${cx}" cy="${cy}" rx="${(rx * k).toFixed(0)}" ry="${(ry * k).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${i === 0 ? 2.4 : 1.8}" opacity="${i === 0 ? 0.38 : 0.13}"/>`,
    )
    .join('');
  return `${reg(whole, C.clay, 10, 8)}
    <path d="${side}" fill="${C.kraftDeep}"/>${overlay(side, cx + rx * 0.15, cy, rx, ry + t, INK, 0.2)}${hatch(side, [cx + rx * 0.1, cy, rx * 0.95, ry + t], { gap: 7, opacity: 0.28 })}${overlay(side, l + 6, cy, 8, ry + t, '#fff', 0.22)}<path d="${side}" fill="none" ${line(3.5)}/>
    <path d="${top}" fill="${C.kraft}"/>${overlay(top, l, cy - ry, rx * 0.5, ry * 2, '#fff', 0.2)}${overlay(top, cx + rx * 0.5, cy - ry, rx * 0.55, ry * 2, INK, 0.1)}${rings}<path d="${top}" fill="none" ${line(3.5)}/>`;
}

/** Bóng một món đổ xuống khay (lệch phải vì sáng từ trên trái). */
const rest = (cx, cy, rx, ry = rx * 0.2) => `<ellipse cx="${cx + 6}" cy="${cy + 1}" rx="${rx}" ry="${ry}" fill="${INK}" opacity="0.26"/>`;

/** Dải tối bên phải một khối thu nhỏ dần về đáy: cạnh trái của dải nghiêng song song với thành khối thay vì dựng đứng. */
function shade(bodyD, [top, bottom], [leftTop, leftBottom, right], { fill = 0.18, gap = 8, lines = 0.24 } = {}) {
  const id = uid('sb');
  const poly = `M${leftTop} ${top}H${right}V${bottom}H${leftBottom}Z`;
  return `<clipPath id="${id}"><path d="${bodyD}"/></clipPath><g clip-path="url(#${id})"><path d="${poly}" fill="${INK}" opacity="${fill}"/>${hatch(poly, [Math.min(leftTop, leftBottom), top, right - Math.min(leftTop, leftBottom), bottom - top], { opacity: lines, gap })}</g>`;
}

/** Phin trên cốc thủy tinh: cốc, đĩa phin, thân phin, nắp có núm cùng là khối thép tô bóng giống nhau; cà phê dâng dần trong cốc. */
const phin = ({ withShadow = true, withSteam = true, loose = true } = {}) => {
  const glass = 'M144 212L158 322A42 9 0 0 0 242 322L256 212Z';
  const coffee = 'M151 268L158 322A42 9 0 0 0 242 322L249 268Z';
  const plate = cylinder({ cx: 200, rx: 84, ry: 12, top: 198, bottom: 207, fill: C.steel });
  const chamber = cylinder({ cx: 200, rx: 47, ry: 9, top: 148, bottom: 198, fill: C.steel });
  const lid = cylinder({ cx: 200, rx: 52, ry: 9, top: 130, bottom: 148, fill: C.steel });
  const topEllipse = (cy, rx, ry, hi = 0.34) =>
    `<ellipse cx="200" cy="${cy}" rx="${rx}" ry="${ry}" fill="${C.steel}" ${line(3.3)}/>${overlay(`M${200 - rx} ${cy}A${rx} ${ry} 0 0 1 ${200 + rx} ${cy}A${rx} ${ry} 0 0 1 ${200 - rx} ${cy}Z`, 200 - rx, cy - ry, rx * 0.8, ry * 2, '#fff', hi)}`;
  return `
  ${withShadow ? contact(206, 366, 142) : ''}
  ${layer(
    'm',
    `${withShadow ? `${tray({ cx: 202, cy: 330, rx: 136, ry: 27 })}${rest(204, 327, 46, 9)}` : ''}
    ${reg(glass, C.clay, 8, 6)}
    <path d="${glass}" fill="${C.card}"/>
    <g class="fx fx-level" ${origin(200, 330)}><path d="${coffee}" fill="${C.bean}"/>${overlay(coffee, 216, 262, 40, 76, INK, 0.3)}<ellipse cx="200" cy="268" rx="49" ry="7" fill="${C.espresso}" stroke="${INK}" stroke-width="2.4"/><ellipse cx="190" cy="267" rx="15" ry="2.200" fill="${C.card}" opacity="0.28"/></g>
    ${overlay(glass, 150, 214, 7, 100, '#fff', 0.85)}${overlay(glass, 232, 212, 28, 126, INK, 0.1)}
    <path d="M160 313A40 8 0 0 0 240 313" fill="none" stroke="${INK}" stroke-width="2.200" opacity="0.28"/>
    <path d="${glass}" fill="none" ${line(3.5)}/>
    <g class="fx fx-drip" ${origin(200, 228)}><ellipse cx="200" cy="232" rx="5" ry="7" fill="${C.bean}"/></g>
    <g class="fx fx-drip" style="animation-delay:.5s;transform-origin:200px 244px"><ellipse cx="200" cy="248" rx="4.500" ry="6.500" fill="${C.bean}"/></g>
    ${plate.svg}${topEllipse(198, 84, 12)}
    <ellipse cx="200" cy="198" rx="58" ry="7.500" fill="none" stroke="${INK}" stroke-width="2" opacity="0.22"/>
    ${chamber.svg}
    <ellipse cx="200" cy="148" rx="47" ry="9" fill="${INK}" opacity="0.8"/><ellipse cx="200" cy="148" rx="36" ry="6.500" fill="${C.steelDeep}" ${line(2.4)}/>
    <g class="fx fx-lid" ${origin(158, 148)}>
      ${lid.svg}${topEllipse(130, 52, 9, 0.4)}
      <ellipse cx="200" cy="130" rx="34" ry="5" fill="none" stroke="${INK}" stroke-width="2" opacity="0.26"/>
      <rect x="195" y="114" width="10" height="16" fill="${C.steelDeep}" ${line(3)}/>
      <circle cx="200" cy="108" r="11" fill="${C.clay}" ${line(3.5)}/><circle cx="196" cy="104" r="3.200" fill="${C.card}" opacity="0.6"/>
    </g>`,
  )}
  ${
    loose && withShadow
      ? layer(
          'f',
          `<g transform="translate(262 340) rotate(-9)"><path d="M10 0H62" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M10 0H62" stroke="${C.steel}" stroke-width="3" stroke-linecap="round"/><ellipse rx="13" ry="7.500" fill="${C.steel}" ${line(3.2)}/><ellipse cx="-2" cy="-1" rx="6" ry="2.600" fill="#fff" opacity="0.5"/></g>
          ${bean(112, 340, 12, -20, C.bean)}${bean(134, 349, 12, 24, C.bean, '', 0.2)}${bean(92, 350, 11, 62, C.bean, '', 0.1)}`,
        )
      : ''
  }
  ${withSteam ? steam(200, 92, C.clay) : ''}`;
};

/** Một tách men trên đĩa, tâm (cx, cy) là giữa đáy tách. `liquid` là màu nước, `k` là tỷ lệ. Tỷ lệ nằm ở nhóm ngoài để hiệu ứng lắc không làm mất nó. */
const cupAt = (cx, cy, k, liquid, steamColor, cls = 'fx fx-cup', delay = 0) => {
  const body = `M${cx - 56} ${cy - 62}L${cx - 36} ${cy - 4}Q${cx} ${cy + 10} ${cx + 36} ${cy - 4}L${cx + 56} ${cy - 62}Z`;
  const rim = `M${cx - 84} ${cy + 2}v6A84 15 0 0 0 ${cx + 84} ${cy + 8}v-6Z`;
  return `
  <g transform="translate(${cx} ${cy}) scale(${k}) translate(${-cx} ${-cy})">
   <g class="${cls}" style="animation-delay:${delay}s;transform-origin:${cx}px ${cy + 8}px">
    ${rest(cx + 4, cy + 6, 78, 13)}
    <path d="${rim}" fill="${C.porcelain}" ${line(3.5)}/>${overlay(rim, cx + 20, cy, 70, 24, INK, 0.2)}
    <ellipse cx="${cx}" cy="${cy + 2}" rx="84" ry="15" fill="${C.porcelain}" ${line(3.5)}/>${overlay(`M${cx - 84} ${cy + 2}A84 15 0 0 1 ${cx + 84} ${cy + 2}A84 15 0 0 1 ${cx - 84} ${cy + 2}Z`, cx - 84, cy - 14, 36, 30, '#fff', 0.5)}
    <ellipse cx="${cx}" cy="${cy}" rx="56" ry="8" fill="none" stroke="${INK}" stroke-width="2" opacity="0.4"/>
    ${reg(body, C.clay, 7, 6)}
    <path d="${body}" fill="${C.porcelain}"/>${shade(body, [cy - 64, cy + 14], [cx + 24, cx - 2, cx + 62])}${overlay(body, cx - 46, cy - 56, 7, 40, '#fff', 0.7)}
    <path d="${body}" fill="none" ${line(3.6)}/>
    <path d="M${cx + 54} ${cy - 50}h14a17 17 0 0 1 0 34h-22" fill="none" ${line(5)}/>
    <ellipse cx="${cx}" cy="${cy - 62}" rx="56" ry="13" fill="${C.card}" ${line(3.5)}/>
    <ellipse cx="${cx}" cy="${cy - 61}" rx="46" ry="9.500" fill="${liquid}" ${line(2.8)}/>
    <ellipse cx="${cx - 14}" cy="${cy - 63}" rx="16" ry="2.600" fill="${C.card}" opacity="0.3"/>
    ${steam(cx, cy - 74, steamColor)}
   </g>
  </g>`;
};

/** Cặp tách cà phê và trà trên một khay: tách sau nhỏ hơn, đĩa tách trước che một phần đĩa tách sau. */
const cups = () => `
  ${contact(210, 370, 158)}
  ${layer(
    'm',
    `${tray({ cx: 204, cy: 322, rx: 156, ry: 36 })}
    ${cupAt(262, 304, 0.8, C.honey, C.honey, 'fx fx-cup', 0.15)}
    ${cupAt(146, 326, 1, C.bean, C.clay, 'fx fx-cup', 0)}`,
  )}
  ${layer('f', `${leaf(340, 331, 30, -78, C.leafMid, 'fx fx-float')}${bean(314, 338, 11, 20, C.bean, '', 0.1)}`)}`;

/** Chén trà nhỏ: thân bầu, chân đế thấp, viền men xanh. Tâm (cx, cy) là giữa đáy. */
const chen = (cx, cy, liquid, delay = 0) => {
  const body = `M${cx - 30} ${cy - 34}C${cx - 31} ${cy - 12} ${cx - 20} ${cy - 3} ${cx - 14} ${cy - 3}A14 3.500 0 0 0 ${cx + 14} ${cy - 3}C${cx + 20} ${cy - 3} ${cx + 31} ${cy - 12} ${cx + 30} ${cy - 34}Z`;
  return `
  <g class="fx fx-cup" style="animation-delay:${delay}s;transform-origin:${cx}px ${cy}px">
    ${rest(cx + 2, cy - 1, 30, 6)}
    ${reg(body, C.leaf, 6, 5)}
    <path d="${body}" fill="${C.porcelain}"/>${overlay(body, cx + 8, cy - 38, 26, 40, INK, 0.18)}${hatch(body, [cx + 10, cy - 36, 22, 36], { opacity: 0.24, gap: 7 })}${overlay(body, cx - 26, cy - 30, 5, 22, '#fff', 0.7)}
    <path d="M${cx - 30} ${cy - 22}Q${cx} ${cy - 13} ${cx + 30} ${cy - 22}" fill="none" stroke="${C.leaf}" stroke-width="4"/>
    <path d="${body}" fill="none" ${line(3.4)}/>
    <ellipse cx="${cx}" cy="${cy - 34}" rx="30" ry="8" fill="${C.card}" ${line(3.2)}/>
    <ellipse cx="${cx}" cy="${cy - 33}" rx="24" ry="5.500" fill="${liquid}" ${line(2.4)}/>
  </g>`;
};

/** Ấm sứ Bát Tràng trên khay cùng hai chén: thân tròn có dải tối bên phải, vòi liền thân, nắp có núm, họa tiết sen men xanh. */
const POT = 'M92 244C92 200 132 168 182 168C232 168 272 200 272 244C272 290 232 324 182 324C132 324 92 290 92 244Z';
const SPOUT = 'M118 272C76 266 48 230 44 190L70 174C76 200 94 214 128 216Z';
const teapot = () => `
  ${contact(206, 368, 160)}
  ${layer(
    'm',
    `${tray({ cx: 200, cy: 326, rx: 158, ry: 32 })}
    ${rest(190, 324, 72, 12)}
    <g transform="translate(28 50) scale(0.84)">
      <path d="M270 212C328 202 336 288 270 292" stroke="${INK}" stroke-width="17" fill="none" stroke-linecap="round"/>
      <path d="M270 212C328 202 336 288 270 292" stroke="${C.porcelain}" stroke-width="9" fill="none" stroke-linecap="round"/>
      ${reg(SPOUT, C.leaf, 7, 6)}
      <path d="${SPOUT}" fill="${C.porcelain}"/>${overlay(SPOUT, 70, 170, 70, 110, INK, 0.1)}<path d="${SPOUT}" fill="none" ${line(3.8)}/>
      <ellipse cx="57" cy="182" rx="15" ry="5.500" transform="rotate(-30 57 182)" fill="${C.espresso}" ${line(3.2)}/>
      <path d="M66 204C74 224 92 236 114 242" stroke="${C.card}" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.7"/>
      ${reg(POT, C.leaf)}
      ${face(POT, C.porcelain, 3.8)}${overlay(POT, 212, 166, 66, 160, INK, 0.16)}${hatch(POT, [220, 170, 54, 150], { opacity: 0.24 })}${overlay(POT, 108, 214, 9, 64, '#fff', 0.7)}
      <path d="M108 284C140 326 226 326 258 284C250 306 220 322 182 322C148 322 120 306 108 284Z" fill="${C.sageSoft}"/>
      <path d="M104 250C146 272 220 272 262 250" stroke="${C.leafDeep}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <g fill="${C.leaf}" stroke="${C.leafDeep}" stroke-width="2.500">${[-46, -23, 0, 23, 46].map((a) => `<ellipse cx="182" cy="228" rx="8" ry="19" transform="rotate(${a} 182 246)"/>`).join('')}</g>
      <circle cx="182" cy="246" r="6" fill="${C.porcelain}" stroke="${C.leafDeep}" stroke-width="2.500"/>
      <g class="fx fx-lidpot" ${origin(240, 190)}>
        <path d="M126 192C138 150 226 150 238 192Z" fill="${C.porcelain}"/>${overlay('M126 192C138 150 226 150 238 192Z', 200, 150, 40, 44, INK, 0.16)}${overlay('M126 192C138 150 226 150 238 192Z', 140, 160, 8, 24, '#fff', 0.7)}
        <path d="M126 192C138 150 226 150 238 192Z" fill="none" ${line(3.8)}/>
        <ellipse cx="182" cy="192" rx="56" ry="9" fill="${C.card}" ${line(3.2)}/>
        <circle cx="182" cy="152" r="11" fill="${C.leafDeep}" ${line(3.5)}/><circle cx="178" cy="148" r="3" fill="${C.card}" opacity="0.5"/>
      </g>
    </g>
    ${chen(112, 343, C.honey)}
    ${chen(288, 335, C.sage, 0.2)}`,
  )}
  ${steam(78, 188, C.leaf)}`;

// ── Hộp quà ───────────────────────────────────────────────────────
/** Huy hiệu hạt và lá dán trên hộp quà (bản rút gọn của logo). */
const sticker = (cx, cy) => `
  <g transform="translate(${cx} ${cy})">
    <circle r="26" fill="${C.card}" ${line(3.5)}/>
    <g transform="rotate(18)">
      <path d="M0 -17C8 -12 14 -5 14 3C14 13 7 19 0 19C-7 19 -14 13 -14 3C-14 -5 -8 -12 0 -17Z" fill="${C.bean}"/>
      <path d="M0 -17C8 -12 14 -5 14 3C14 13 7 19 0 19C2 12 -3 6 0 -1C-2 -7 1 -12 0 -17Z" fill="${C.leafMid}"/>
    </g>
  </g>`;

/** Hộp quà mở nắp: đồ bên trong nhô lên khỏi miệng hộp; dải ruy băng và nơ phía trước; huy hiệu dán góc hộp. */
function giftBox({ body, ribbon, inside, regColor }) {
  const b = box({ x: 84, y: 220, w: 210, h: 110, dx: 40, dy: 14, fill: body, regColor, open: true });
  return `
    ${contact(220, 340, 150)}
    ${layer(
      'm',
      `${b.back}
      ${inside}
      ${b.near}
      <rect x="168" y="220" width="30" height="110" fill="${ribbon}" ${line(3.2)}/>
      <g class="fx fx-bow" ${origin(183, 224)}>
        <path d="M183 224C142 178 108 214 152 232Z" fill="${ribbon}" ${line(3.2)}/>
        <path d="M183 224C224 178 258 214 214 232Z" fill="${ribbon}" ${line(3.2)}/>
        <path d="M176 232L160 276L180 268Z" fill="${ribbon}" ${line(3.2)}/><path d="M190 232L206 276L186 268Z" fill="${ribbon}" ${line(3.2)}/>
        <circle cx="183" cy="228" r="11" fill="${C.card}" ${line(3.2)}/>
      </g>
      ${sticker(258, 288)}`,
    )}`;
}

const giftCoffee = () =>
  giftBox({
    body: C.kraft,
    ribbon: C.clay,
    regColor: C.clay,
    inside: `
      <g transform="translate(18 58) scale(0.62)">${bag(BAGS.arabica, { withShadow: false, withSteam: false, loose: false, withSpill: false })}</g>
      <g transform="translate(130 38) scale(0.7)">${phin({ withShadow: false, withSteam: false, loose: false })}</g>`,
  }) + steam(262, 124, C.honey);

/** Một gói trà nhỏ đứng thẳng, dùng trong hộp quà trà. */
const packet = (x, y, w, h, fill, accent, delay = 0) => `
  <g class="fx fx-float" style="animation-delay:${delay}s;transform-origin:${x + w / 2}px ${y + h}px">
    <path d="M${x} ${y + 10}L${x + 6} ${y}H${x + w - 6}L${x + w} ${y + 10}V${y + h}H${x}Z" fill="${fill}" ${line(3.2)}/>
    ${overlay(`M${x} ${y + 10}L${x + 6} ${y}H${x + w - 6}L${x + w} ${y + 10}V${y + h}H${x}Z`, x + w * 0.66, y, w * 0.4, h, INK, 0.2)}
    <rect x="${x}" y="${y + 10}" width="${w}" height="8" fill="${accent}" ${line(3)}/>
    ${leaf(x + w / 2, y + h - 24, w * 0.52, 0, C.card)}
  </g>`;

const giftTea = () =>
  giftBox({
    body: C.leafDeep,
    ribbon: C.kraft,
    regColor: C.honey,
    inside: `
      ${packet(104, 116, 56, 124, C.leaf, C.leafDeep)}
      ${packet(168, 98, 56, 142, C.honey, C.kraftDeep, 0.15)}
      ${packet(232, 120, 56, 120, C.sage, C.leafMid, 0.3)}`,
  });

const ARTS = {
  'bag-robusta': () => bag(BAGS.robusta),
  'bag-arabica': () => bag(BAGS.arabica),
  'bag-blend': () => bag(BAGS.blend),
  'drip-box': dripBox,
  'tin-tea': teaTin,
  'box-tea': teaBox,
  'pouch-tea': pouchTea,
  'jar-lotus': jarLotus,
  phin,
  cups,
  teapot,
  'gift-coffee': giftCoffee,
  'gift-tea': giftTea,
};

/**
 * Trả về chuỗi SVG hoàn chỉnh cho sản phẩm; `alt` được đọc bởi trình đọc màn hình.
 * `floor: false` bỏ mặt sàn (dùng khi hình đặt lên nền riêng, như hero hay hộp quà).
 */
export function artSvg(id, alt = '', { floor: withFloor = true } = {}) {
  const body = (ARTS[id] ?? ARTS['tin-tea'])();
  return `<svg class="art" viewBox="34 56 332 332" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${alt.replace(/"/g, '&quot;')}" preserveAspectRatio="xMidYMid meet">${withFloor ? floor() : ''}${body}</svg>`;
}

export const ART_IDS = Object.keys(ARTS);
