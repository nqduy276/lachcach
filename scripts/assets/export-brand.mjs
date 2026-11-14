// Xuất tệp thương hiệu từ frontend/src/common/brand.js để logo trong cửa hàng, favicon và tài liệu luôn là một bản vẽ duy nhất.
//   frontend/public/favicon.svg           biểu tượng trên nền tròn màu giấy, dùng làm favicon
//   frontend/public/brand/mark.svg        biểu tượng trong suốt, màu chuẩn
//   frontend/public/brand/mark-light.svg  biểu tượng cho nền tối
//   frontend/public/brand/logo.svg        biểu tượng + chữ Lách Tách (chữ là đường nét lấy từ phông Lách Tách Display, không cần tải phông)
// Chạy: node scripts/assets/export-brand.mjs

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { BRAND_COLORS, markSvg, WORDMARK } from '#frontend/src/common/brand.js';

import { DIRS } from '../paths.mjs';

const root = DIRS.web;
const out = (p) => join(root, 'frontend', 'public', p);
await mkdir(out('brand'), { recursive: true });

const strip = (svg) => svg.replace(/ class="brand-mark"/, '');
const fixed = (colors) => strip(markSvg({ size: 256, title: 'Lách Tách', colors, detail: 'full' }));
const inner = (colors, size = 64) =>
  strip(markSvg({ size, colors, detail: 'full' }))
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');

const light = { ...BRAND_COLORS, bean: '#d2b08c', beanLight: '#e8cfae', inside: '#4a2f20', leaf: '#9fbd8d', leafLight: '#c5dbb6', vein: '#2b1f17' };
await writeFile(out('brand/mark.svg'), fixed(BRAND_COLORS) + '\n');
await writeFile(out('brand/mark-light.svg'), fixed(light) + '\n');

// Favicon: biểu tượng đặt giữa nền tròn màu giấy, thu nhỏ để có lề. Cỡ favicon rất nhỏ nên dùng bản giản lược.
const small = strip(markSvg({ size: 64, colors: BRAND_COLORS, detail: 'simple' }))
  .replace(/^<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '');
await writeFile(
  out('favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="#f3ecdd"/><g transform="translate(32 32) scale(0.84) translate(-32 -32)">${small}</g></svg>\n`,
);

// Logo ngang: biểu tượng bên trái, chữ bên phải. Chữ cao 27 đơn vị, căn giữa theo biểu tượng.
const wordH = 25;
const wordW = (WORDMARK.width * wordH) / WORDMARK.height;
const total = 70 + wordW + 6;
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total.toFixed(1)} 72" role="img" aria-label="Lách Tách">
  <g transform="translate(0 4)">${inner(BRAND_COLORS)}</g>
  <g transform="translate(70 ${((72 - wordH) / 2).toFixed(1)}) scale(${(wordH / WORDMARK.height).toFixed(5)})"><path d="${WORDMARK.d}" fill="${BRAND_COLORS.ink}"/></g>
</svg>
`;
await writeFile(out('brand/logo.svg'), logo);
console.log('Đã xuất: favicon.svg, brand/mark.svg, brand/mark-light.svg, brand/logo.svg');
