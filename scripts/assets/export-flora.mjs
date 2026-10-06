// npm run report:hinh
//
// Xuất các hình vẽ tay của trang chủ (cành cà phê, cành trà) và biểu tượng thương hiệu thành PDF vector để dùng trong
// báo cáo LaTeX (bao-cao/hinh/). Một nguồn vẽ duy nhất: src/shop/flora.js và src/shared/brand.js.
// Cần `rsvg-convert` (gói librsvg, brew install librsvg). Các tệp PDF đã sinh được đưa vào kho nên dựng báo cáo
// bằng LaTeX không cần chạy lệnh này.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coffeeBranch, teaSprig } from '../../src/shop/art/flora.js';
import { DIRS } from '../paths.mjs';

const root = DIRS.web;
const out = join(DIRS.report, 'hinh');
mkdirSync(out, { recursive: true });

try {
  execFileSync('rsvg-convert', ['--version'], { stdio: 'ignore' });
} catch {
  console.error('Không tìm thấy rsvg-convert. Cài bằng: brew install librsvg');
  process.exit(1);
}

// Các lớp CSS của trang chủ (styles/home.css) được chép thành <style> để rsvg tô đúng màu.
const STYLE = `<style>.fl-leaf{fill:#6f8f63}.fl-tea .fl-leaf{fill:#466741}.fl-reg,.fl-reg2{fill:#d49b35}.fl-cherry{fill:#a8472f}</style>`;
const sized = (svg, w, h) => svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `).replace('>', `>${STYLE}`);

const files = [
  ['canh-ca-phe', sized(coffeeBranch(), 260, 360)],
  ['canh-tra', sized(teaSprig(), 200, 340)],
];

for (const [name, svg] of files) {
  writeFileSync(join(out, `${name}.svg`), svg);
  execFileSync('rsvg-convert', ['-f', 'pdf', '-o', join(out, `${name}.pdf`), join(out, `${name}.svg`)]);
  console.log('  ', `${name}.pdf`);
}

// Biểu tượng thương hiệu (bản chuẩn và bản cho nền tối)
for (const name of ['mark', 'mark-light']) {
  execFileSync('rsvg-convert', ['-f', 'pdf', '-o', join(out, `${name}.pdf`), join(root, 'public', 'brand', `${name}.svg`)]);
  console.log('  ', `${name}.pdf`);
}
