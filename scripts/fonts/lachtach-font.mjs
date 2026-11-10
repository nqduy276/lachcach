// Lắp bộ glyph của phông Lách Tách Display từ xương chữ (glyphs.mjs) và ngòi bút (pen.mjs):
// tính khoảng cách chữ, dựng toàn bộ chữ cái tiếng Việt có dấu, chữ số, dấu câu, rồi ghi TTF/WOFF.

import { BASE, compose, toneName, VIET_TONES, VIET_VOWELS } from './glyphs.mjs';
import { bounds, FRAME, strokesToPolygons } from './pen.mjs';
import { buildTtf, ttfToWoff } from './ttf.mjs';

export const FAMILY = 'Lách Tách Display';
export const METRICS = { upm: 1000, ascent: 1000, descent: 300, xHeight: 480, capHeight: 700 };

const LEFT_STEM = new Set([...'bhklmnpriıBDEFHIKLMNPR']);
const RIGHT_STEM = new Set([...'adqumnhilıHIMNU']);
const ROUND = new Set([...'ocegsaqdbpCGOQS0689']);
const DIAG = new Set([...'vwxyzAVWXYTZ7']);

function sidebearings(ch) {
  const base = ch.normalize('NFD')[0];
  let l = 40;
  let r = 40;
  if (LEFT_STEM.has(base)) l = 48;
  if (RIGHT_STEM.has(base)) r = 48;
  if (ROUND.has(base)) {
    if (!LEFT_STEM.has(base)) l = 36;
    if (!RIGHT_STEM.has(base)) r = 36;
  }
  if (DIAG.has(base)) l = r = 16;
  if ('ft'.includes(base)) {
    l = 24;
    r = 30;
  }
  if ('.,:;!?·…\'’‘"“”'.includes(ch)) l = r = 46;
  if ('()[]|'.includes(ch)) l = r = 30;
  if ('-–—+=×÷<>≤≥≈→'.includes(ch)) l = r = 52;
  return [l, r];
}

const round = (p) => [Math.round(p[0]), Math.round(p[1])];
function cleanPolygon(poly) {
  const out = [];
  for (const p of poly.map(round)) if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out.length >= 3 ? out : null;
}

/** Strokes -> glyph: đặt chữ sao cho cạnh trái cách mép `lsb`, tính advance. `core` là phần chữ nền dùng đo khoảng cách. */
function makeGlyph(ch, strokes, coreStrokes = strokes) {
  const polys = strokesToPolygons(strokes);
  const core = coreStrokes === strokes ? polys : strokesToPolygons(coreStrokes);
  if (!polys.length) return { polys: [], advance: 280 };
  const cb = bounds(core);
  const [l, r] = sidebearings(ch);
  const dx = l - cb.x0;
  const moved = polys.map((poly) => poly.map(([x, y]) => [x + dx, y]));
  return { polys: moved.map(cleanPolygon).filter(Boolean), advance: Math.round(cb.x1 - cb.x0 + l + r) };
}

function vietnameseStrokes() {
  const out = new Map();
  const tittle = (s) => [...s, Object.assign([[0, FRAME.x + 160]], { pen: 27 })];
  for (const capital of [false, true]) {
    for (const letter of VIET_VOWELS) {
      for (const tone of VIET_TONES) {
        const code = ((capital ? letter.toUpperCase() : letter) + tone).normalize('NFC');
        if ([...code].length !== 1) continue;
        const name = toneName(tone);
        const { strokes, core } = compose(letter, name, capital);
        const withDot = !capital && letter === 'i' && (!name || name === 'dotBelow');
        out.set(code, { strokes: withDot ? tittle(strokes) : strokes, core });
      }
    }
  }
  return out;
}

export function buildGlyphSet() {
  const set = new Map(); // ký tự -> { polys, advance }
  const viet = vietnameseStrokes();
  for (const [ch, strokes] of Object.entries(BASE)) {
    if (ch === 'ı') continue;
    set.set(ch, makeGlyph(ch, strokes));
  }
  for (const [ch, { strokes, core }] of viet) set.set(ch, makeGlyph(ch, strokes, core));
  // ₫: đ có gạch chân
  const dong = [
    ...BASE['đ'],
    [
      [-30, -96],
      [380, -96],
    ],
  ];
  set.set('₫', makeGlyph('₫', dong, BASE['đ']));
  return set;
}

function fontObject(set) {
  const glyphs = [];
  glyphs.push({
    name: '.notdef',
    advance: 520,
    contours: [
      [
        [60, 0],
        [60, 700],
        [460, 700],
        [460, 0],
      ],
      [
        [120, 60],
        [400, 60],
        [400, 640],
        [120, 640],
      ],
    ],
  });
  glyphs.push({ name: 'space', unicode: 32, advance: 280, contours: [] });
  const entries = [...set.entries()].filter(([ch]) => ch !== ' ').sort((a, b) => a[0].codePointAt(0) - b[0].codePointAt(0));
  for (const [ch, g] of entries) {
    glyphs.push({
      name: `uni${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`,
      unicode: ch.codePointAt(0),
      advance: g.advance,
      contours: g.polys,
    });
  }
  return {
    glyphs,
    family: FAMILY,
    version: '1.000',
    ascent: METRICS.ascent,
    descent: METRICS.descent,
    xHeight: METRICS.xHeight,
    capHeight: METRICS.capHeight,
    copyright: 'Lách Tách Display, thiết kế cho đồ án Thương mại điện tử CO3027. Cấp phép SIL Open Font License 1.1.',
  };
}

export function buildFonts() {
  const set = buildGlyphSet();
  const ttf = buildTtf(fontObject(set));
  return { set, ttf, woff: ttfToWoff(ttf), chars: [...set.keys()] };
}

/** Dựng đường viền SVG (d) cho một chuỗi chữ, cắt sát nét mực: dùng cho logo để không phụ thuộc phông. */
export function textPath(text, { size = 100, tracking = 0 } = {}) {
  const set = buildGlyphSet();
  const k = size / METRICS.upm;
  let x = 0;
  const polys = [];
  for (const ch of text.normalize('NFC')) {
    const g = set.get(ch);
    if (!g) {
      x += 280;
      continue;
    }
    for (const poly of g.polys) polys.push(poly.map(([px, py]) => [(px + x) * k, (METRICS.ascent - py) * k]));
    x += g.advance + tracking;
  }
  const all = polys.flat();
  const x0 = Math.min(...all.map((p) => p[0]));
  const y0 = Math.min(...all.map((p) => p[1]));
  const x1 = Math.max(...all.map((p) => p[0]));
  const y1 = Math.max(...all.map((p) => p[1]));
  const d = polys.map((poly) => poly.map(([px, py], i) => `${i ? 'L' : 'M'}${(px - x0).toFixed(1)} ${(py - y0).toFixed(1)}`).join('') + 'Z').join('');
  return { d, width: +(x1 - x0).toFixed(1), height: +(y1 - y0).toFixed(1) };
}
