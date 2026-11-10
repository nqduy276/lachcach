// npm run design-facts
//
// Tính tỷ lệ tương phản WCAG của các cặp màu chữ và nền chính trong cửa hàng, ghi ra bao-cao/du-lieu/tuong-phan.tex
// để báo cáo (phần 3.2 thiết kế hình ảnh) nêu số đo thật thay vì nhận xét chủ quan.
// Ngưỡng WCAG 2.1 AA: 4,5 : 1 cho chữ thường, 3 : 1 cho chữ lớn (từ 24 px, hoặc 19 px đậm) và biểu tượng.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DIRS } from '../paths.mjs';
import { mdTableToTex } from './latex.mjs';

const root = DIRS.web;
const EN = process.argv.includes('en');
const t = (vi, en) => (EN ? en : vi);
const outDir = join(DIRS.report, EN ? 'du-lieu-en' : 'du-lieu');
mkdirSync(outDir, { recursive: true });

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PAIRS = [
  [t('Chữ chính trên nền giấy', 'Main text on the paper ground'), '#2b1f17', '#f3ecdd', t('Nội dung, tiêu đề', 'Body text, headings')],
  [t('Chữ phụ trên nền giấy', 'Secondary text on the paper ground'), '#66554a', '#f3ecdd', t('Mô tả, ghi chú', 'Descriptions, notes')],
  [t('Chữ chính trên thẻ giấy ngà', 'Main text on the ivory card'), '#2b1f17', '#faf6ec', t('Thẻ sản phẩm, biểu mẫu', 'Product cards, forms')],
  [t('Chữ phụ trên thẻ giấy ngà', 'Secondary text on the ivory card'), '#66554a', '#faf6ec', t('Mô tả trong thẻ', 'Descriptions inside cards')],
  [
    t('Chữ giấy trên nút chính', 'Paper-colored text on the primary button'),
    '#f3ecdd',
    '#2b1f17',
    t('Nút Thanh toán, Thêm vào giỏ', 'Pay and Add to cart buttons'),
  ],
  [t('Chữ lá thẫm trên nền lá nhạt', 'Deep-leaf text on pale leaf'), '#2f4a31', '#d8dec4', t('Nhãn trà, thanh tiến độ', 'Tea labels, progress bars')],
  [
    t('Chữ đất nung trên nền giấy', 'Terracotta text on the paper ground'),
    '#a8472f',
    '#f3ecdd',
    t('Dòng dẫn đầu mục, giá giảm', 'Section eyebrows, discounted prices'),
  ],
  [
    t('Chữ đất nung trên thẻ giấy ngà', 'Terracotta text on the ivory card'),
    '#a8472f',
    '#faf6ec',
    t('Con dấu ngày rang, cảnh báo tồn kho', 'Roast-date stamp, low-stock warning'),
  ],
  [t('Chữ giấy trên nhãn đất nung', 'Paper-colored text on a terracotta label'), '#f3ecdd', '#a8472f', t('Nhãn dán "Bán chạy"', '"Best seller" sticker')],
  [
    t('Chữ lá trên nền giấy', 'Leaf text on the paper ground'),
    '#466741',
    '#f3ecdd',
    t('Liên kết, chữ nghiêng nhấn trong tiêu đề', 'Links, italic accents in headings'),
  ],
  [
    t('Chữ kraft nhạt trên chân trang', 'Light kraft text on the footer'),
    '#dcc7a3',
    '#2b1f17',
    t('Liên kết chân trang, dải chữ chạy', 'Footer links, scrolling ribbon'),
  ],
  [t('Biểu tượng mực trên thẻ giấy ngà', 'Ink icon on the ivory card'), '#2b1f17', '#faf6ec', t('Biểu tượng (ngưỡng 3 : 1)', 'Icons (3 : 1 threshold)')],
  [
    t('Biểu tượng: lớp màu in lệch (đất nung) trên thẻ giấy ngà', 'Icon: off-register color layer (terracotta) on the ivory card'),
    '#a8472f',
    '#faf6ec',
    t('Biểu tượng (ngưỡng 3 : 1)', 'Icons (3 : 1 threshold)'),
  ],
];

const rows = PAIRS.map(([label, fg, bg, use]) => {
  const ratio = contrast(fg, bg);
  const need = /^(Biểu tượng|Icon)/.test(label) ? 3 : 4.5;
  return `| ${label} | ${fg} ${t('trên', 'on')} ${bg} | ${EN ? ratio.toFixed(2) : ratio.toFixed(2).replace('.', ',')} : 1 | ${ratio >= need ? t('Đạt', 'Pass') : t('Chưa đạt', 'Fail')} (${EN ? String(need) : String(need).replace('.', ',')} : 1) | ${use} |`;
});
const table = [
  `| ${t('Cặp màu', 'Color pair')} | ${t('Chữ trên nền', 'Text on ground')} | ${t('Tỷ lệ', 'Ratio')} | ${t('Kết quả AA', 'AA result')} | ${t('Dùng ở', 'Used in')} |`,
  '| --- | --- | --- | --- | --- |',
  ...rows,
].join('\n');
writeFileSync(join(outDir, 'tuong-phan.tex'), `% Sinh tự động bởi scripts/design-facts.mjs, không sửa tay.\n${mdTableToTex(table)}\n`);
console.log(table);
