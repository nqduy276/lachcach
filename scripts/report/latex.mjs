// Chuyển văn bản Markdown (một tập con: đoạn, nhấn mạnh, mã, liên kết, bảng) thành LaTeX cho báo cáo đồ án.
// Dùng ở scripts/finance-model.mjs và scripts/design-facts.mjs để mọi bảng số liệu trong báo cáo được sinh từ mã,
// và dùng khi chuyển các chương Markdown ban đầu sang LaTeX. Bộ gói và macro đi kèm nằm ở bao-cao/hcmut.sty.

import { marked } from 'marked';

/** Thoát các ký tự đặc biệt của LaTeX. */
export function texEscape(text) {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

/** Văn bản cho \href: chỉ cần thoát %, #, & (hyperref đọc nguyên văn phần còn lại). */
const urlEscape = (url) => url.replace(/([%#&])/g, '\\$1');

/** Mã trong dòng: phông đơn cách, cho phép ngắt dòng sau dấu / . _ - , để đường dẫn dài không tràn lề. */
function codeInline(text) {
  const body = texEscape(text).replace(/(\/|\\_|\.|-|,)(?=[^\s])/g, '$1\\allowbreak{}');
  return `\\code{${body}}`;
}

/** Nội dung dòng (các token con của đoạn, ô bảng, mục danh sách). */
export function inline(tokens = []) {
  return tokens
    .map((t) => {
      switch (t.type) {
        case 'text':
          return t.tokens ? inline(t.tokens) : texEscape(t.text);
        case 'escape':
          return texEscape(t.text);
        case 'strong':
          return `\\textbf{${inline(t.tokens)}}`;
        case 'em':
          return `\\textit{${inline(t.tokens)}}`;
        case 'codespan':
          return codeInline(t.text);
        case 'del':
          return inline(t.tokens);
        case 'br':
          return '\\newline{}';
        case 'link':
          return /^https?:/.test(t.href) ? `\\href{${urlEscape(t.href)}}{${inline(t.tokens)}}` : inline(t.tokens);
        case 'image':
          return texEscape(t.text);
        default:
          return texEscape(t.raw ?? '');
      }
    })
    .join('');
}

// ── Bảng ─────────────────────────────────────────────────────────
const NUMERIC = /^[−\-–+]?\d[\d.,]*(\s?(₫|%|tr|đ|đơn|điểm|ms|kB|px|ngày|tháng|năm|triệu|tỷ|g|ml|°C|USD|VND|M|×|: ?1))?$/;
const plain = (cell) =>
  cell.tokens
    .map((t) => t.text ?? t.raw ?? '')
    .join('')
    .replace(/\*\*/g, '')
    .trim();

/** Chọn kiểu cột cho từng cột: `r` cho số, `l` cho chữ ngắn, `X` (co giãn, có trọng số) cho chữ dài. */
function columnPlan(header, rows) {
  const cols = header.map((h, i) => {
    const cells = rows.map((r) => plain(r[i])).filter((c) => c && c !== '–');
    const numeric = cells.length > 0 && cells.every((c) => NUMERIC.test(c));
    const longest = Math.max(plain(h).length * 0.8, ...cells.map((c) => c.length));
    const average = cells.length ? cells.reduce((a, c) => a + c.length, 0) / cells.length : 0;
    const word = Math.max(
      0,
      ...plain(h)
        .split(/\s+/)
        .map((w) => w.length),
    );
    return { numeric, longest, average, word, head: plain(h).length };
  });
  // Cột có tiêu đề dài không đặt cố định, để tiêu đề được xuống dòng thay vì chiếm hết bề rộng của các cột chữ.
  const fixed = cols.map((c) => (c.numeric || c.longest <= 16) && c.head <= 12);
  if (fixed.every(Boolean)) return { cols, fixed, stretch: false };
  return { cols, fixed, stretch: true };
}

/** Bảng Markdown (đã lexer) thành LaTeX dùng xltabular/longtable và booktabs. */
export function tableToTex(token) {
  const { header, rows } = token;
  const plan = columnPlan(header, rows);
  const { cols } = plan;
  // Bảng nhiều cột số thì cho mọi cột co giãn theo độ dài nội dung để vừa khít bề rộng trang.
  const wide = !plan.stretch && cols.length >= 5;
  const stretch = plan.stretch || wide;
  const fixed = wide ? cols.map(() => false) : plan.fixed;
  const flexible = cols.map((c, i) => (fixed[i] ? 0 : wide ? Math.min(Math.max(c.longest, c.word * 1.25, 7), 24) : Math.sqrt(Math.max(c.average, 12))));
  const totalFlex = flexible.reduce((a, b) => a + b, 0);
  const count = flexible.filter(Boolean).length;
  const spec = cols
    .map((c, i) => {
      const align = token.align[i];
      if (!fixed[i]) {
        const weight = ((flexible[i] / totalFlex) * count).toFixed(2);
        const ragged = c.numeric ? '\\raggedleft' : '\\raggedright';
        return `>{\\hsize=${weight}\\hsize${ragged}\\arraybackslash}X`;
      }
      return c.numeric || align === 'right' ? 'r' : align === 'center' ? 'c' : 'l';
    })
    .join('');
  const head = header.map((h) => `\\textbf{${inline(h.tokens).replace(/\\textbf\{([^{}]*)\}/g, '$1')}}`).join(' & ');
  const body = rows.map((r) => `${r.map((c) => inline(c.tokens)).join(' & ')} \\\\`).join('\n');
  const env = stretch ? 'xltabular' : 'longtable';
  const begin = stretch ? `\\begin{xltabular}{\\linewidth}{${spec}}` : `\\begin{longtable}{${spec}}`;
  return [
    '{\\lachtachtable',
    begin,
    `\\toprule\n\\rowcolor{paper2}${head} \\\\\n\\midrule\n\\endfirsthead`,
    `\\toprule\n\\rowcolor{paper2}${head} \\\\\n\\midrule\n\\endhead`,
    '\\bottomrule\n\\endlastfoot',
    body,
    `\\end{${env}}`,
    '}',
  ].join('\n');
}

/** Bảng Markdown dạng chuỗi (như scripts/finance-model.mjs sinh ra) thành LaTeX. */
export function mdTableToTex(md) {
  const table = marked.lexer(md).find((t) => t.type === 'table');
  if (!table) throw new Error('Không tìm thấy bảng Markdown để chuyển sang LaTeX');
  return tableToTex(table);
}
