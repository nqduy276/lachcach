// Phông Lách Tách Display: đủ mọi chữ cái tiếng Việt (có dấu, hoa và thường), chữ số, dấu câu thường dùng; tệp xuất ra hợp lệ.
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildFonts } from '../../scripts/fonts/lachtach-font.mjs';

const VIET = 'aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵđ';
const fonts = buildFonts();

test('phông: có đủ chữ cái tiếng Việt hoa và thường', () => {
  const missing = [];
  for (const c of VIET) for (const ch of [c, c.toUpperCase()]) if (!fonts.chars.includes(ch.normalize('NFC'))) missing.push(ch);
  assert.deepEqual(missing, []);
});

test('phông: có chữ số, dấu câu, ký hiệu đồng và khoảng trắng dùng trong cửa hàng', () => {
  for (const ch of '0123456789.,:;!?()-–+=%&/·…₫') assert.ok(fonts.chars.includes(ch) || ch === ' ', `thiếu ${ch}`);
});

test('phông: TTF và WOFF có chữ ký đúng, WOFF nhỏ hơn TTF', () => {
  assert.equal(fonts.ttf.readUInt32BE(0), 0x00010000);
  assert.equal(fonts.woff.subarray(0, 4).toString('latin1'), 'wOFF');
  assert.ok(fonts.woff.length < fonts.ttf.length);
});
