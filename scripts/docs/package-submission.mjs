// npm run nop-bai
//
// Gom bài nộp vào nop-bai/ (ở gốc dự án), mỗi mục của đề một thư mục riêng, sao chép từ bản đang làm (không đụng vào bản gốc):
//   1-bao-cao-pdf/      báo cáo PDF (tiếng Việt và tiếng Anh)
//   2-bao-cao-latex/    mã LaTeX của báo cáo (dựng lại được: cd bao-cao && latexmk), kèm ảnh chụp và sơ đồ nó dùng
//   3-ma-nguon/         web/ (mã nguồn chạy được), slides/ (mã dựng slide), tai-lieu/ (kiến trúc, API, ảnh chụp), hướng dẫn cài đặt
//   4-slides/           slide PowerPoint sửa được và PDF (tiếng Việt và tiếng Anh), ghi chú trình bày, phông chữ và liên kết bản trực tuyến
//   5-video/            kịch bản video giới thiệu (video chưa quay)
//   KIEM-TRA-YEU-CAU.md đối chiếu từng yêu cầu của giáo viên với bài đã làm
// Cần TeX Live (latexmk, xelatex) và Chrome của Puppeteer (đã có trong cây phụ thuộc).

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { DIRS } from '../paths.mjs';

const { web, report, slides: slidesSrc, docs, shots, diagrams, submission: out } = DIRS;
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const step = (t) => console.log(`\n• ${t}`);
const ARTIFACT = 'https://claude.ai/artifact/Lfou56JsGWoHD4huv6rJ4b';

rmSync(out, { recursive: true, force: true });
for (const d of ['1-bao-cao-pdf', '2-bao-cao-latex', '3-ma-nguon', '4-slides', '5-video']) mkdirSync(join(out, d), { recursive: true });

const IGNORED = new Set(['.DS_Store', 'node_modules', 'dist', '.git', '.claude', '.vscode', 'skills-lock.json', 'out', 'out-en', 'out-local', 'out-local-en', 'shots', 'build', 'nop-bai']);
const skip = (...names) => (src) => !names.includes(basename(src)) && basename(src) !== '.DS_Store' && !/^tmp-/.test(basename(src));
// Tệp .env chứa khóa (Gemini) và mật khẩu: tuyệt đối không đưa vào bài nộp; chỉ .env.example (không có giá trị thật) được kèm theo.
const isSecret = (src) => /^\.env(\..+)?$/.test(basename(src)) && basename(src) !== '.env.example';
const clean = (...extra) => (src) => skip(...IGNORED, ...extra)(src) && !isSecret(src);

// ── 2. LaTeX ──────────────────────────────────────────────────────
step('2-bao-cao-latex: sao chép mã LaTeX, ảnh chụp và sơ đồ');
const tex = join(out, '2-bao-cao-latex');
cpSync(report, join(tex, 'bao-cao'), {
  recursive: true,
  filter: (src) => (skip(...IGNORED)(src) && !/\.(pdf|synctex\.gz)$/.test(src)) || /\/hinh\/[^/]+\.pdf$/.test(src),
});
cpSync(shots, join(tex, 'anh-chup'), { recursive: true, filter: skip() });
cpSync(diagrams, join(tex, 'so-do'), { recursive: true, filter: skip() });
// Trong bản làm việc báo cáo gọi ảnh ở tai-lieu/ và web/content/; trong gói nộp chúng nằm ngay cạnh thư mục bao-cao
const rewrite = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) rewrite(p);
    else if (/\.(tex|sty)$/.test(name)) {
      const s = readFileSync(p, 'utf8');
      const t = s.replaceAll('../tai-lieu/anh-chup/', '../anh-chup/').replaceAll('../web/content/diagrams/', '../so-do/');
      if (t !== s) writeFileSync(p, t);
    }
  }
};
rewrite(join(tex, 'bao-cao'));
writeFileSync(
  join(tex, 'README.md'),
  `# Báo cáo Lách Tách: mã LaTeX

Dựng bằng XeLaTeX (cần TeX Live; macOS: \`brew install texlive\`).

\`\`\`bash
cd bao-cao
latexmk Bao-cao-Lach-Tach.tex      # bản tiếng Việt: Bao-cao-Lach-Tach.pdf (tệp trung gian vào build/)
latexmk Bao-cao-Lach-Tach-EN.tex   # bản tiếng Anh: Bao-cao-Lach-Tach-EN.pdf
\`\`\`

Cả hai bản dùng Times New Roman và bìa theo mẫu báo cáo của Trường Đại học Bách khoa TP.HCM (khung đôi, logo trường); trên máy không có Times New Roman thì \`hcmut.sty\` tự dùng TeX Gyre Termes (cùng kiểu Times).

- \`bao-cao/Bao-cao-Lach-Tach.tex\` (tiếng Việt) và \`bao-cao/Bao-cao-Lach-Tach-EN.tex\` (tiếng Anh): tệp chính; \`hcmut.sty\`: kiểu trình bày và bìa; \`anh/hcmut.png\`: logo trường.
- \`bao-cao/thongtin.tex\` (Việt) và \`bao-cao/thongtin-en.tex\` (Anh): **điền tên nhóm, thành viên khác, học kỳ trên bìa** (giảng viên đã điền) (các dòng có dấu [ ]).
- \`bao-cao/chuong/\` và \`bao-cao/chuong-en/\`: các chương; \`bao-cao/du-lieu/\` và \`bao-cao/du-lieu-en/\`: bảng số liệu (sinh tự động từ \`web/scripts/report/finance-model.mjs\` của mã nguồn, không sửa tay).
- \`bao-cao/fonts/LachTachDisplay.ttf\`: phông riêng của thương hiệu, dùng cho bìa và tiêu đề chương.
- \`anh-chup/\`, \`so-do/\`: ảnh chụp giao diện và sơ đồ mà các chương gọi bằng đường dẫn \`../anh-chup\` và \`../so-do\`; giữ nguyên vị trí tương đối.
- Có thể mở bằng Overleaf (chọn trình biên dịch XeLaTeX, thư mục chính \`bao-cao\`) hoặc VS Code với extension LaTeX Workshop.
`,
);
step('Dựng thử hai báo cáo (Việt, Anh) từ chính thư mục LaTeX vừa sao chép');
const REPORTS = ['Bao-cao-Lach-Tach', 'Bao-cao-Lach-Tach-EN'];
for (const name of REPORTS) {
  sh('latexmk', ['-quiet', `${name}.tex`], { cwd: join(tex, 'bao-cao') });
  cpSync(join(tex, 'bao-cao', `${name}.pdf`), join(out, '1-bao-cao-pdf', `${name}.pdf`));
}
for (const f of ['build', ...REPORTS.flatMap((n) => [`${n}.pdf`, `${n}.synctex.gz`])]) rmSync(join(tex, 'bao-cao', f), { recursive: true, force: true });

// ── 3. Mã nguồn ───────────────────────────────────────────────────
step('3-ma-nguon: sao chép web/, slides/ (mã dựng) và tai-lieu/');
const code = join(out, '3-ma-nguon');
const inData = (src) => relative(web, src).split('/').slice(0, 2).join('/') === 'server/data';
cpSync(web, join(code, 'web'), { recursive: true, filter: (src) => clean()(src) && !inData(src) });
// Slide: chỉ mã và tài nguyên, không lấy các tệp sinh ra (chúng nằm ở 4-slides)
cpSync(slidesSrc, join(code, 'slides'), { recursive: true, filter: (src) => clean()(src) && !/\.(pdf|pptx)$/.test(src) && !['Ghi-chu-thuyet-trinh.md', 'Speaker-notes-EN.md'].includes(basename(src)) });
cpSync(docs, join(code, 'tai-lieu'), { recursive: true, filter: clean() });

step('Chạy kiểm thử trong bản sao (nối tạm node_modules, xong gỡ ngay)');
const codeWeb = join(code, 'web');
symlinkSync(join(web, 'node_modules'), join(codeWeb, 'node_modules'), 'dir');
let passed = '?';
try {
  const log = execFileSync('node', ['--disable-warning=ExperimentalWarning', '--test', '--test-reporter=tap', ...readdirSync(join(codeWeb, 'tests')).filter((f) => f.endsWith('.test.js')).map((f) => join('tests', f))], { cwd: codeWeb, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const m = log.match(/# pass (\d+)/);
  const failed = log.match(/# fail (\d+)/);
  if (failed && failed[1] !== '0') throw new Error(`kiểm thử trong bản sao có ${failed[1]} bài hỏng`);
  passed = m ? m[1] : '?';
  console.log(`  kiểm thử trong bản sao: ${passed} bài đạt`);
} finally {
  unlinkSync(join(codeWeb, 'node_modules'));
}
// Bài kiểm thử mô hình tài chính có thể tạo thư mục báo cáo rỗng trong bản sao; báo cáo nằm ở thư mục khác nên bỏ đi
rmSync(join(code, 'bao-cao'), { recursive: true, force: true });
rmSync(join(codeWeb, 'server', 'data'), { recursive: true, force: true });

writeFileSync(
  join(code, 'HUONG-DAN-CAI-DAT.md'),
  `# Cài đặt và chạy

Cần Node.js 24 trở lên (máy chủ dùng \`node:sqlite\` có sẵn trong Node nên không cần cài cơ sở dữ liệu riêng).

\`\`\`bash
cd web
npm ci
npm run dev       # máy chủ API (http://localhost:8787) rồi giao diện (http://localhost:5173)
npm test          # ${passed} bài kiểm thử (thanh toán, giá cá nhân hóa, gợi ý, chatbot, API, cơ sở dữ liệu)
npm run start     # dựng bản tĩnh rồi phục vụ cả giao diện lẫn API ở http://localhost:8787
\`\`\`

- Khách hàng: nút người ở đầu trang (\`#/tai-khoan\`) để tạo tài khoản và đăng nhập; ưu đãi theo hạng và "Chào bạn mới" chỉ có khi đã đăng nhập.
- Trang quản trị: \`#/quan-tri\`, mật khẩu mặc định \`lachtach-demo\` (chỉ để chạy thử; đặt biến môi trường \`ADMIN_PASSWORD\` khi đưa lên mạng). Nút "Nạp dữ liệu mẫu" trong Tổng quan tạo 90 ngày đơn hàng để dashboard có số liệu.
- Trợ lý và gợi ý bằng lời dùng Gemini nếu có khóa: sao chép \`web/.env.example\` thành \`web/.env\`, điền \`GEMINI_API_KEY\` (khóa miễn phí ở https://aistudio.google.com/apikey), chạy \`npm run ai:check\` để thử. Không có khóa thì trợ lý trả lời bằng luật. **Gói nộp này không chứa khóa nào.**
- Trợ lý trò chuyện: lịch sử chỉ lưu cho khách đã đăng nhập, theo tài khoản (giữ 30 ngày và 50 tin, đổi bằng \`CHAT_RETENTION_DAYS\`, \`CHAT_KEEP_MESSAGES\`; khách tự xóa được); khách chưa đăng nhập không được lưu gì. Việc dọn dữ liệu cũ chạy nền mỗi giờ (\`server/retention.js\`).
- Cơ sở dữ liệu là một tệp SQLite tự tạo ở \`web/server/data/lachtach.db\` (đổi bằng \`DB_PATH\`). Lược đồ và danh sách API: \`tai-lieu/API.md\`, \`tai-lieu/ARCHITECTURE.md\`.
- Không có máy chủ (\`npm run dev:web\`) thì cửa hàng vẫn chạy ở chế độ trình duyệt (dữ liệu trong \`localStorage\`); khi đó gợi ý theo hành vi, chatbot, tài khoản, giá cá nhân hóa, chia sẻ và dashboard từ cơ sở dữ liệu sẽ tắt.
- Các lệnh còn lại (xuất logo, dựng phông, chụp ảnh giao diện, dựng báo cáo và slide) ở \`web/README.md\`. Báo cáo, slide và ảnh chụp là các thư mục anh em của \`web/\` trong bản làm việc đầy đủ; trong gói này mã dựng slide ở \`slides/\`, còn mã LaTeX ở \`2-bao-cao-latex/\`.
`,
);

// ── 4. Slides ─────────────────────────────────────────────────────
step('4-slides: dựng lại slide (Việt, Anh), xuất PPTX, PDF và ghi chú trình bày');
const slides = join(out, '4-slides');
const DECKS = [
  { en: false, local: 'out-local', posted: 'out', base: 'Slides-Lach-Tach', notes: 'Ghi-chu-thuyet-trinh.md', source: 'nguon-slide' },
  { en: true, local: 'out-local-en', posted: 'out-en', base: 'Slides-Lach-Tach-EN', notes: 'Speaker-notes-EN.md', source: 'nguon-slide-en' },
];
for (const d of DECKS) {
  const flag = d.en ? ['en'] : [];
  sh('node', [join(slidesSrc, 'build.mjs'), join(slidesSrc, d.local), 'local', ...flag], { stdio: ['ignore', 'pipe', 'inherit'] });
  sh('node', [join(slidesSrc, 'build.mjs'), join(slidesSrc, d.posted), ...flag], { stdio: ['ignore', 'pipe', 'inherit'] });
  const env = { ...process.env, DIR: `${d.local}/project` };
  sh('node', [join(slidesSrc, 'export-pdf.cjs'), join(slides, `${d.base}.pdf`)], { env });
  sh('node', [join(slidesSrc, 'export-pptx.mjs'), join(slides, `${d.base}.pptx`)], { env });
  sh('node', [join(slidesSrc, 'export-notes.mjs'), join(slides, d.notes)], { env: { ...process.env, DIR: `${d.posted}/project` } });
  cpSync(join(slidesSrc, d.posted, 'project'), join(slides, d.source), { recursive: true });
}
cpSync(join(slidesSrc, 'fonts'), join(slides, 'phong-chu'), { recursive: true, filter: skip() });
const deck = JSON.parse(readFileSync(join(slidesSrc, 'out/project/deck.json'), 'utf8'));
writeFileSync(
  join(slides, 'LIEN-KET.md'),
  `# Slides Lách Tách

- **\`Slides-Lach-Tach.pptx\`** (tiếng Việt) và **\`Slides-Lach-Tach-EN.pptx\`** (tiếng Anh): bản PowerPoint sửa được (${deck.order.length} slide, 16:9). Chữ, bảng, ảnh và liên kết nguồn đều là đối tượng PowerPoint thật; cài các phông trong \`phong-chu/\` trước khi mở (xem \`phong-chu/README.md\`).
- **\`Slides-Lach-Tach.pdf\`** và **\`Slides-Lach-Tach-EN.pdf\`**: bản PDF (${deck.order.length} trang, liên kết nguồn bấm được).
- **Bản trực tuyến tiếng Việt** (trình chiếu, xuất PowerPoint hoặc PDF từ menu của trang): ${ARTIFACT}
- \`Ghi-chu-thuyet-trinh.md\` (Việt) và \`Speaker-notes-EN.md\` (Anh): lời dẫn gợi ý cho từng slide.
- \`nguon-slide/\` và \`nguon-slide-en/\`: tệp \`deck.json\` và HTML từng slide đúng như đã đăng.
- Mã dựng slide: \`3-ma-nguon/slides/\` (\`build.mjs\`; số liệu lấy trực tiếp từ mô hình tài chính trong \`3-ma-nguon/web\`).

Còn phải điền ở slide bìa (hai bản): tên nhóm, thành viên, ngày trình bày (giảng viên đã điền).
`,
);

// ── 5. Video ──────────────────────────────────────────────────────
step('5-video: kịch bản');
cpSync(join(docs, 'KICH-BAN-VIDEO.md'), join(out, '5-video/KICH-BAN-VIDEO.md'));
writeFileSync(join(out, '5-video/README.md'), '# Video giới thiệu\n\n**Chưa quay.** Đề yêu cầu video giới thiệu sản phẩm và dịch vụ (không phải video demo phần mềm). Kịch bản 85 giây, lời dẫn và danh sách cảnh cần quay nằm ở `KICH-BAN-VIDEO.md`. Khi có video, đặt tệp vào thư mục này.\n');

// ── Gốc ───────────────────────────────────────────────────────────
cpSync(join(docs, 'KIEM-TRA-YEU-CAU-GIAO-VIEN.md'), join(out, 'KIEM-TRA-YEU-CAU.md'));
// Rà lần cuối: không được có khóa API hay tệp .env nào lọt vào gói nộp.
function scan(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) scan(p);
    else {
      if (isSecret(p)) throw new Error(`Tệp bí mật lọt vào gói nộp: ${p}`);
      if (/\.(js|mjs|cjs|json|md|tex|html|css|txt|mmd|svg|env\.example)$/.test(name) && /AIza[0-9A-Za-z_-]{30,}/.test(readFileSync(p, 'utf8'))) throw new Error(`Có chuỗi giống khóa Google trong gói nộp: ${p}`);
    }
  }
}
step('Rà soát: không có khóa hay tệp .env trong gói nộp');
scan(out);
const size = (d) => execFileSync('du', ['-sh', d]).toString().split('\t')[0];
console.log('\nXong. Thư mục nop-bai/:');
for (const d of readdirSync(out)) console.log('  ', d.padEnd(22), existsSync(join(out, d)) && !d.endsWith('.md') ? size(join(out, d)) : '');
