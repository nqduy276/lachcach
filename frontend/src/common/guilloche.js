// Họa tiết guilloche: các đường hypotrochoid chồng lên nhau, kỹ thuật in bảo an trên tiền giấy và séc.
// Mỗi giao dịch có một họa tiết riêng sinh từ mã duyệt (seed), giống cách cryptogram là duy nhất cho mỗi giao dịch.

import { hash32, mulberry32 } from '#shared/domain/ids.js';

const NS = 'http://www.w3.org/2000/svg';

/** Điểm trên đường hypotrochoid với R = 1, r = 1/k, độ lệch d. */
function point(theta, k, d, phase) {
  const inner = (k - 1) / k;
  const x = inner * Math.cos(theta) + d * Math.cos((k - 1) * theta + phase);
  const y = inner * Math.sin(theta) - d * Math.sin((k - 1) * theta + phase);
  return [x, y];
}

function curve(k, d, phase, steps = 360) {
  let path = '';
  for (let i = 0; i <= steps; i++) {
    const [x, y] = point((i / steps) * Math.PI * 2, k, d, phase);
    path += `${i === 0 ? 'M' : 'L'}${x.toFixed(3)},${y.toFixed(3)}`;
  }
  return `${path}Z`;
}

/** Nội suy lá trà → mật ong → đất nung: cùng bảng màu với cửa hàng. */
function irisColor(t) {
  const hue = 125 + (14 - 125) * t;
  return `hsl(${hue.toFixed(0)} 42% ${(34 + 10 * Math.sin(t * Math.PI)).toFixed(0)}%)`;
}

/**
 * @param {string} seed mã duyệt hoặc mã đơn
 * @param {{ strokes?: number, width?: number }} [options]
 * @returns {SVGGElement} nhóm SVG vẽ trong hệ tọa độ [-1.3, 1.3]
 */
export function guillocheGroup(seed, { strokes = 34, width = 0.0085 } = {}) {
  const rnd = mulberry32(hash32(String(seed)));
  const kOuter = 6 + Math.floor(rnd() * 6); // số "cánh" 6..11
  const kInner = kOuter + 2 + Math.floor(rnd() * 3);
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('fill', 'none');
  g.setAttribute('stroke-linejoin', 'round');

  for (let i = 0; i < strokes; i++) {
    const t = i / (strokes - 1);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', curve(kOuter, 0.05 + 0.26 * t, i * 0.21));
    path.setAttribute('stroke', irisColor(t));
    path.setAttribute('stroke-width', width);
    path.setAttribute('opacity', '0.8');
    g.append(path);
  }
  for (let i = 0; i < Math.round(strokes * 0.6); i++) {
    const t = i / (strokes * 0.6);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', curve(kInner, 0.04 + 0.16 * t, i * 0.33 + 1));
    path.setAttribute('stroke', irisColor(1 - t));
    path.setAttribute('stroke-width', width);
    path.setAttribute('opacity', '0.7');
    path.setAttribute('transform', 'scale(0.52)');
    g.append(path);
  }
  return g;
}

/** Con dấu tròn: họa tiết guilloche + viền mực + mã duyệt ở giữa. */
export function guillocheSeal(seed, { size = 132, label = '' } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-1.3 -1.3 2.6 2.6');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label || 'Con dấu bảo an sinh từ mã duyệt');
  svg.classList.add('seal');

  const disc = document.createElementNS(NS, 'circle');
  disc.setAttribute('r', '1.22');
  disc.setAttribute('fill', 'var(--panel)');
  disc.setAttribute('stroke', 'var(--ink)');
  disc.setAttribute('stroke-width', '0.03');
  svg.append(disc, guillocheGroup(seed));

  const center = document.createElementNS(NS, 'circle');
  center.setAttribute('r', '0.46');
  center.setAttribute('fill', 'var(--panel)');
  center.setAttribute('stroke', 'var(--ink)');
  center.setAttribute('stroke-width', '0.02');
  svg.append(center);

  if (label) {
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('font-size', '0.2');
    text.setAttribute('font-family', 'var(--font-mono)');
    text.setAttribute('font-weight', '600');
    text.setAttribute('fill', 'var(--ink)');
    text.textContent = label;
    svg.append(text);
  }
  return svg;
}

/** Họa tiết mờ làm nền cho trạng thái trống. */
export function guillocheGhost(seed, { size = 180 } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-1.3 -1.3 2.6 2.6');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('seal', 'seal-ghost');
  svg.append(guillocheGroup(seed, { strokes: 26, width: 0.007 }));
  return svg;
}
