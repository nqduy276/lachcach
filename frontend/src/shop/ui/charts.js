// Biểu đồ vẽ tay bằng SVG và HTML cho dashboard: không dùng thư viện ngoài, chạy được khi không có mạng.

import { h, svg } from '../../common/dom.js';

const NS_H = 220;

/** Rút gọn số tiền VND cho trục: 1.250.000 → "1,3 tr". */
export const shortVnd = (v) =>
  v >= 1e9
    ? `${(v / 1e9).toFixed(1).replace('.', ',')} tỷ`
    : v >= 1e6
      ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',')} tr`
      : v >= 1e3
        ? `${Math.round(v / 1e3)} nghìn`
        : String(v);

const niceMax = (v) => {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
};

/**
 * Biểu đồ đường có vùng tô, đường lưới và chú thích khi rê chuột hoặc bấm phím mũi tên.
 * @param {{ label: string, value: number }[]} points
 * @param {{ format?: (v: number) => string, axis?: (v: number) => string, caption: string }} options
 */
export function lineChart(points, { format = String, axis = shortVnd, caption }) {
  const W = 760;
  const H = NS_H;
  const pad = { l: 56, r: 12, t: 12, b: 26 };
  const max = niceMax(Math.max(...points.map((p) => p.value), 1));
  const x = (i) => pad.l + (points.length < 2 ? 0 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${H - pad.b} L${x(0).toFixed(1)} ${H - pad.b} Z`;

  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const v = max * t;
    return svg(
      'g',
      null,
      svg('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: 'ch-grid' }),
      svg('text', { x: pad.l - 8, y: y(v) + 4, class: 'ch-axis', 'text-anchor': 'end' }, axis(v)),
    );
  });
  const step = Math.max(1, Math.ceil(points.length / 7));
  const ticks = points.map((p, i) =>
    i % step === 0 || i === points.length - 1
      ? svg('text', { x: x(i), y: H - 6, class: 'ch-axis', 'text-anchor': i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle' }, p.label)
      : null,
  );

  const dot = svg('circle', { r: 5, class: 'ch-dot', cy: 0, cx: 0, visibility: 'hidden' });
  const guide = svg('line', { y1: pad.t, y2: H - pad.b, class: 'ch-guide', x1: 0, x2: 0, visibility: 'hidden' });
  const tip = h('div', { class: 'ch-tip', hidden: true, 'aria-hidden': 'true' });
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': caption });
  root.append(
    svg(
      'defs',
      null,
      svg(
        'linearGradient',
        { id: 'ch-fill', x1: 0, x2: 0, y1: 0, y2: 1 },
        svg('stop', { offset: 0, 'stop-color': 'var(--leaf)', 'stop-opacity': 0.32 }),
        svg('stop', { offset: 1, 'stop-color': 'var(--leaf)', 'stop-opacity': 0 }),
      ),
    ),
    ...grid,
    ...ticks,
    svg('path', { d: area, fill: 'url(#ch-fill)' }),
    svg('path', { d: line, class: 'ch-line', fill: 'none' }),
    guide,
    dot,
  );

  const wrap = h('div', { class: 'chart-wrap', tabIndex: 0 }, root, tip);
  const show = (i) => {
    const p = points[Math.max(0, Math.min(points.length - 1, i))];
    const idx = points.indexOf(p);
    guide.setAttribute('x1', x(idx));
    guide.setAttribute('x2', x(idx));
    dot.setAttribute('cx', x(idx));
    dot.setAttribute('cy', y(p.value));
    dot.setAttribute('visibility', 'visible');
    guide.setAttribute('visibility', 'visible');
    tip.hidden = false;
    tip.replaceChildren(h('strong', null, format(p.value)), h('span', null, p.label));
    tip.style.left = `${(x(idx) / W) * 100}%`;
    tip.style.top = `${(y(p.value) / H) * 100}%`;
    wrap.dataset.index = String(idx);
  };
  wrap.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    show(Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (points.length - 1)));
  });
  wrap.addEventListener('pointerleave', () => {
    tip.hidden = true;
    dot.setAttribute('visibility', 'hidden');
    guide.setAttribute('visibility', 'hidden');
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    show(Number(wrap.dataset.index ?? points.length - 1) + (e.key === 'ArrowRight' ? 1 : -1));
  });
  return wrap;
}

/** Danh sách thanh ngang: mỗi hàng một nhãn, một thanh theo tỷ lệ và một giá trị. */
export function barList(rows, { max = Math.max(...rows.map((r) => r.value), 1), color = 'var(--leaf)' } = {}) {
  return h(
    'ul',
    { class: 'bar-list' },
    rows.map((r) =>
      h(
        'li',
        null,
        h('span', { class: 'bl-label' }, r.label),
        h('span', { class: 'bl-bar', style: { '--w': `${Math.max(2, (r.value / max) * 100)}%`, '--c': r.color ?? color } }),
        h('span', { class: 'bl-value num' }, r.text ?? String(r.value)),
      ),
    ),
  );
}

/** Phễu: các bước nối tiếp, mỗi bước hiện số lượng, thanh theo tỷ lệ so với bước đầu và mức rơi so với bước trước. */
export function funnel(steps) {
  const top = Math.max(steps[0]?.value ?? 1, 1);
  return h(
    'ol',
    { class: 'funnel' },
    steps.map((s, i) => {
      const share = s.value / top;
      const drop = i > 0 && steps[i - 1].value ? 1 - s.value / steps[i - 1].value : 0;
      return h(
        'li',
        null,
        h('div', { class: 'fn-head' }, h('span', null, s.label), h('strong', { class: 'num' }, s.value.toLocaleString('vi-VN'))),
        h('div', { class: 'fn-track' }, h('span', { style: { '--w': `${Math.max(1.5, share * 100)}%` } })),
        h(
          'p',
          { class: 'fn-note num' },
          i === 0 ? 'Mốc 100%' : `${(share * 100).toFixed(1).replace('.', ',')}% so với đầu phễu${drop ? `, mất ${(drop * 100).toFixed(0)}% ở bước này` : ''}`,
        ),
      );
    }),
  );
}
