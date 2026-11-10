// Trình ghi TrueType tối giản (không phụ thuộc thư viện): glyf đường viền thẳng, cmap định dạng 4, name, post 3.
// Đủ để trình duyệt, XeTeX và hệ điều hành nhận phông. Kèm bộ nén WOFF 1.0 bằng zlib.

import { deflateSync } from 'node:zlib';

const u16 = (v) => Buffer.from([(v >> 8) & 255, v & 255]);
const i16 = (v) => u16(v & 0xffff);
const u32 = (v) => Buffer.from([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
const pad4 = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);

function checksum(buf) {
  const b = pad4(buf);
  let sum = 0;
  for (let i = 0; i < b.length; i += 4) sum = (sum + b.readUInt32BE(i)) >>> 0;
  return sum;
}

/** Một glyph đơn giản: danh sách đường viền, mỗi đường là mảng điểm nguyên [x, y] theo chiều kim đồng hồ. */
function glyphData(contours) {
  if (!contours.length) return { buf: Buffer.alloc(0), bbox: [0, 0, 0, 0] };
  const pts = contours.flat();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const parts = [i16(contours.length), i16(bbox[0]), i16(bbox[1]), i16(bbox[2]), i16(bbox[3])];
  let end = -1;
  for (const c of contours) {
    end += c.length;
    parts.push(u16(end));
  }
  parts.push(u16(0)); // không có chỉ thị
  const flags = [];
  for (let i = 0; i < pts.length; i++) flags.push(0x01 | (i === 0 ? 0x40 : 0)); // trên đường cong; cờ chồng lấp ở điểm đầu
  parts.push(Buffer.from(flags));
  let px = 0;
  for (const [x] of pts) {
    parts.push(i16(x - px));
    px = x;
  }
  let py = 0;
  for (const [, y] of pts) {
    parts.push(i16(y - py));
    py = y;
  }
  return { buf: pad4(Buffer.concat(parts)), bbox };
}

/**
 * @param {{ glyphs: { name: string, unicode?: number, advance: number, contours: number[][][] }[], family: string,
 *  version: string, ascent: number, descent: number, xHeight: number, capHeight: number, copyright: string }} font
 */
export function buildTtf(font) {
  const { glyphs } = font;
  const n = glyphs.length;
  const gd = glyphs.map((g) => glyphData(g.contours));

  // glyf, loca
  const loca = [];
  let off = 0;
  const glyfParts = [];
  for (const g of gd) {
    loca.push(off);
    glyfParts.push(g.buf);
    off += g.buf.length;
  }
  loca.push(off);
  const glyf = Buffer.concat(glyfParts);
  const locaBuf = Buffer.concat(loca.map(u32));

  // hmtx
  const hmtx = Buffer.concat(glyphs.map((g, i) => Buffer.concat([u16(g.advance), i16(gd[i].bbox[0])])));

  let xMin = Infinity;
  let yMin = Infinity;
  let xMax = -Infinity;
  let yMax = -Infinity;
  let maxPts = 0;
  let maxCont = 0;
  for (let i = 0; i < n; i++) {
    if (!glyphs[i].contours.length) continue;
    const b = gd[i].bbox;
    xMin = Math.min(xMin, b[0]);
    yMin = Math.min(yMin, b[1]);
    xMax = Math.max(xMax, b[2]);
    yMax = Math.max(yMax, b[3]);
    maxPts = Math.max(maxPts, glyphs[i].contours.flat().length);
    maxCont = Math.max(maxCont, glyphs[i].contours.length);
  }
  const advMax = Math.max(...glyphs.map((g) => g.advance));
  const minLsb = Math.min(...gd.map((g, i) => (glyphs[i].contours.length ? g.bbox[0] : 0)));
  const minRsb = Math.min(...glyphs.map((g, i) => (glyphs[i].contours.length ? g.advance - gd[i].bbox[2] : 0)));
  const now = Math.floor(Date.UTC(2026, 9, 6) / 1000) + 2082844800; // giây từ 1904

  const head = Buffer.concat([
    u32(0x00010000),
    u32(0x00010000),
    u32(0),
    u32(0x5f0f3cf5),
    u16(0x0003),
    u16(1000),
    u32(0),
    u32(now),
    u32(0),
    u32(now),
    i16(xMin),
    i16(yMin),
    i16(xMax),
    i16(yMax),
    u16(0),
    u16(8),
    i16(2),
    i16(1),
    i16(0),
  ]);
  const hhea = Buffer.concat([
    u32(0x00010000),
    i16(font.ascent),
    i16(-font.descent),
    i16(0),
    u16(advMax),
    i16(minLsb),
    i16(minRsb),
    i16(xMax),
    i16(1),
    i16(0),
    i16(0),
    i16(0),
    i16(0),
    i16(0),
    i16(0),
    i16(0),
    u16(n),
  ]);
  const maxp = Buffer.concat([
    u32(0x00010000),
    u16(n),
    u16(maxPts),
    u16(maxCont),
    u16(0),
    u16(0),
    u16(2),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
  ]);

  const uni = glyphs
    .map((g, i) => ({ code: g.unicode, id: i }))
    .filter((e) => e.code != null)
    .sort((a, b) => a.code - b.code);
  const first = uni[0].code;
  const last = uni[uni.length - 1].code;
  const avgWidth = Math.round(glyphs.reduce((s, g) => s + g.advance, 0) / n);
  const os2 = Buffer.concat([
    u16(4),
    i16(avgWidth),
    u16(600),
    u16(5),
    u16(0),
    i16(650),
    i16(600),
    i16(0),
    i16(75),
    i16(650),
    i16(600),
    i16(0),
    i16(350),
    i16(100),
    i16(500),
    i16(0),
    Buffer.alloc(10),
    u32((0b111 | (1 << 29) | (1 << 31)) >>> 0),
    u32(1 << 1),
    u32(0),
    u32(0),
    Buffer.from('LTCH'),
    u16(0x00c0),
    u16(first),
    u16(last),
    i16(font.ascent - 60),
    i16(-font.descent + 60),
    i16(0),
    u16(font.ascent + 60),
    u16(font.descent + 60),
    u32(1),
    u32(0),
    i16(font.xHeight),
    i16(font.capHeight),
    u16(0),
    u16(32),
    u16(1),
  ]);

  // cmap định dạng 4
  const segs = [];
  for (const e of uni) {
    const s = segs[segs.length - 1];
    if (s && e.code === s.end + 1 && e.id === s.startId + (e.code - s.start)) s.end = e.code;
    else segs.push({ start: e.code, end: e.code, startId: e.id });
  }
  segs.push({ start: 0xffff, end: 0xffff, startId: 0, last: true });
  const segCount = segs.length;
  const sr = 2 * 2 ** Math.floor(Math.log2(segCount));
  const f4 = Buffer.concat([
    u16(4),
    u16(16 + segCount * 8),
    u16(0),
    u16(segCount * 2),
    u16(sr),
    u16(Math.log2(sr / 2)),
    u16(segCount * 2 - sr),
    ...segs.map((s) => u16(s.end)),
    u16(0),
    ...segs.map((s) => u16(s.start)),
    ...segs.map((s) => u16(s.last ? 1 : (s.startId - s.start) & 0xffff)),
    ...segs.map(() => u16(0)),
  ]);
  const cmap = Buffer.concat([u16(0), u16(2), u16(0), u16(3), u32(20), u16(3), u16(1), u32(20), f4]);

  // name
  const utf16 = (s) => Buffer.from(s, 'utf16le').swap16();
  const strings = [
    [0, font.copyright],
    [1, font.family],
    [2, 'Regular'],
    [3, `${font.family} ${font.version}`],
    [4, font.family],
    [5, `Version ${font.version}`],
    [6, font.family.replace(/[^A-Za-z0-9]/g, '') + '-Regular'],
  ];
  const recs = [];
  const heap = [];
  let hoff = 0;
  for (const [id, s] of strings) {
    const b = utf16(s);
    recs.push(Buffer.concat([u16(3), u16(1), u16(0x409), u16(id), u16(b.length), u16(hoff)]));
    heap.push(b);
    hoff += b.length;
  }
  const name = Buffer.concat([u16(0), u16(strings.length), u16(6 + strings.length * 12), ...recs, ...heap]);
  const post = Buffer.concat([u32(0x00030000), u32(0), i16(-110), i16(48), u32(0), u32(0), u32(0), u32(0), u32(0)]);

  const tables = { 'OS/2': os2, cmap, glyf, head, hhea, hmtx, loca: locaBuf, maxp, name, post };
  const tags = Object.keys(tables).sort();
  const numTables = tags.length;
  const sr2 = 16 * 2 ** Math.floor(Math.log2(numTables));
  let offset = 12 + numTables * 16;
  const dir = [];
  const bodies = [];
  const sums = {};
  for (const t of tags) {
    const b = tables[t];
    sums[t] = checksum(b);
    dir.push(Buffer.concat([Buffer.from(t, 'latin1'), u32(sums[t]), u32(offset), u32(b.length)]));
    const p = pad4(b);
    bodies.push(p);
    offset += p.length;
  }
  const header = Buffer.concat([u32(0x00010000), u16(numTables), u16(sr2), u16(Math.log2(sr2 / 16)), u16(numTables * 16 - sr2)]);
  const file = Buffer.concat([header, ...dir, ...bodies]);
  const total = checksum(file);
  const adj = (0xb1b0afba - total) >>> 0;
  const headOffset = 12 + numTables * 16 + tags.slice(0, tags.indexOf('head')).reduce((s, t) => s + pad4(tables[t]).length, 0);
  file.writeUInt32BE(adj, headOffset + 8);
  return file;
}

/** Nén thành WOFF 1.0. */
export function ttfToWoff(ttf) {
  const numTables = ttf.readUInt16BE(4);
  const entries = [];
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    entries.push({ tag: ttf.subarray(o, o + 4), sum: ttf.readUInt32BE(o + 4), off: ttf.readUInt32BE(o + 8), len: ttf.readUInt32BE(o + 12) });
  }
  let offset = 44 + numTables * 20;
  const dir = [];
  const bodies = [];
  for (const e of entries) {
    const raw = ttf.subarray(e.off, e.off + e.len);
    const z = deflateSync(raw, { level: 9 });
    const use = z.length < raw.length ? z : raw;
    dir.push(Buffer.concat([e.tag, u32(offset), u32(use.length), u32(raw.length), u32(e.sum)]));
    const p = pad4(use);
    bodies.push(p);
    offset += p.length;
  }
  const totalLen = offset;
  const header = Buffer.concat([
    Buffer.from('wOFF'),
    u32(0x00010000),
    u32(totalLen),
    u16(numTables),
    u16(0),
    u32(ttf.length),
    u16(1),
    u16(0),
    u32(0),
    u32(0),
    u32(0),
    u32(0),
    u32(0),
  ]);
  return Buffer.concat([header, ...dir, ...bodies]);
}
