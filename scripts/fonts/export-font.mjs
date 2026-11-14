// npm run font
//
// Dựng phông "Lách Tách Display" từ xương chữ và ngòi bút bản rộng (scripts/fonts/*) và ghi:
//   frontend/src/assets/fonts/lach-tach-display.woff   dùng cho web (Vite đóng gói, đường dẫn tương đối)
//   frontend/src/assets/fonts/lach-tach-display.ttf    cài vào máy; bản sao ở bao-cao/fonts cho báo cáo XeLaTeX
//   bao-cao/fonts/LachTachDisplay.ttf
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DIRS } from '../paths.mjs';
import { buildFonts, textPath } from './lachtach-font.mjs';

const root = DIRS.web;
const { ttf, woff, chars } = buildFonts();
await mkdir(join(root, 'frontend', 'src', 'assets', 'fonts'), { recursive: true });
await mkdir(join(DIRS.report, 'fonts'), { recursive: true });
await writeFile(join(root, 'frontend', 'src', 'assets', 'fonts', 'lach-tach-display.woff'), woff);
await writeFile(join(root, 'frontend', 'src', 'assets', 'fonts', 'lach-tach-display.ttf'), ttf);
await writeFile(join(DIRS.report, 'fonts', 'LachTachDisplay.ttf'), ttf);
// Chữ "Lách Tách" thành đường nét, dùng cho logo (frontend/src/common/brand.js) mà không cần tải phông.
const mark = textPath('Lách Tách', { size: 100 });
await writeFile(
  join(root, 'frontend', 'src', 'common', 'wordmark.generated.js'),
  `// Tệp sinh tự động bởi scripts/fonts/export-font.mjs (npm run font): chữ "Lách Tách" bằng phông Lách Tách Display.\nexport const WORDMARK = ${JSON.stringify(mark)};\n`,
);
console.log(`Đã dựng phông: ${chars.length} ký tự, TTF ${(ttf.length / 1024).toFixed(0)} KB, WOFF ${(woff.length / 1024).toFixed(0)} KB`);
