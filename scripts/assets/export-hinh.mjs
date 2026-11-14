// npm run report:hinh
//
// Xuất biểu tượng thương hiệu (bản chuẩn và bản cho nền tối) thành PDF vector để dùng trong báo cáo LaTeX (bao-cao/hinh/).
// Nguồn vẽ duy nhất là frontend/src/common/brand.js, qua các tệp SVG do `node scripts/assets/export-brand.mjs` xuất.
// Cần `rsvg-convert` (gói librsvg, brew install librsvg). Các tệp PDF đã sinh được đưa vào kho nên dựng báo cáo
// bằng LaTeX không cần chạy lệnh này.

import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { DIRS } from '../paths.mjs';

const out = join(DIRS.report, 'hinh');
mkdirSync(out, { recursive: true });

try {
  execFileSync('rsvg-convert', ['--version'], { stdio: 'ignore' });
} catch {
  console.error('Không tìm thấy rsvg-convert. Cài bằng: brew install librsvg');
  process.exit(1);
}

for (const name of ['mark', 'mark-light']) {
  execFileSync('rsvg-convert', ['-f', 'pdf', '-o', join(out, `${name}.pdf`), join(DIRS.web, 'frontend', 'public', 'brand', `${name}.svg`)]);
  console.log('  ', `${name}.pdf`);
}
