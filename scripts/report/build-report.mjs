// npm run report
//
// Dựng hai báo cáo đồ án thành PDF bằng LaTeX (XeLaTeX qua latexmk): tiếng Việt và tiếng Anh.
//   1. Sinh lại các bảng số liệu từ scripts/report/finance-model.mjs và design-facts.mjs
//      (bao-cao/du-lieu/*.tex cho bản Việt, bao-cao/du-lieu-en/*.tex cho bản Anh)
//      để số trong báo cáo luôn khớp với mã nguồn và dashboard.
//   2. Chạy latexmk trong bao-cao: tệp trung gian vào build/, kết quả là
//      bao-cao/Bao-cao-Lach-Tach.pdf và bao-cao/Bao-cao-Lach-Tach-EN.pdf.
// Cần TeX Live (latexmk, xelatex). Muốn sửa nội dung thì mở bao-cao bằng VS Code với extension LaTeX Workshop.
// Chỉ dựng một bản: npm run report -- vi   hoặc   npm run report -- en

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { DIRS } from '../paths.mjs';

const root = DIRS.web;
const dir = DIRS.report;

const want = process.argv.slice(2).filter((a) => a === 'vi' || a === 'en');
const langs = want.length ? want : ['vi', 'en'];
const MAIN = { vi: 'Bao-cao-Lach-Tach', en: 'Bao-cao-Lach-Tach-EN' };

for (const lang of langs) {
  for (const script of ['finance-model.mjs', 'design-facts.mjs']) {
    execFileSync('node', [join(root, 'scripts', 'report', script), ...(lang === 'en' ? ['en'] : [])], { stdio: 'ignore' });
  }
}

try {
  execFileSync('latexmk', ['-version'], { stdio: 'ignore' });
} catch {
  console.error('Không tìm thấy latexmk. Cài TeX Live (macOS: brew install texlive) rồi chạy lại.');
  process.exit(1);
}

for (const lang of langs) {
  try {
    execFileSync('latexmk', ['-quiet', `${MAIN[lang]}.tex`], { cwd: dir, stdio: 'inherit' });
  } catch {
    console.error(`LaTeX báo lỗi. Xem bao-cao/build/${MAIN[lang]}.log (dòng lỗi có dạng "./tệp.tex:số dòng:").`);
    process.exit(1);
  }
  console.log(`Đã dựng bao-cao/${MAIN[lang]}.pdf`);
}
