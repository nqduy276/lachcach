// npm run diagrams
//
// 1. Sinh các file .mmd từ dữ liệu của ứng dụng (luồng thanh toán, máy trạng thái, bảng phí).
// 2. Sinh content/WORKFLOWS.md (bảng từng bước của mọi luồng).
// 3. Dùng Mermaid CLI xuất mọi .mmd trong content/diagrams/ ra .svg và .png.
//
// Các sơ đồ viết tay (01, 07, 08, 10, 11, 12, 13) không bị ghi đè.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { sampleContext } from '../../src/domain/context.js';
import { computeFees } from '../../src/domain/fees.js';
import { formatMoney } from '../../src/domain/money.js';
import { simulate } from '../../src/engine/player.js';
import { getFlow } from '../../src/flows/index.js';
import {
  HAPPY_ANSWERS,
  buildWorkflowsMarkdown,
  flowToSequence,
  stateMachineToMermaid,
} from './mermaid-generators.mjs';
import { DIRS } from '../paths.mjs';

const root = DIRS.web;
const diagramsDir = DIRS.diagrams;
mkdirSync(diagramsDir, { recursive: true });

const write = (name, text) => {
  writeFileSync(join(diagramsDir, name), text);
  console.log(`  ghi ${name}`);
};

// ── 1. Sơ đồ sinh từ mã nguồn ───────────────────────────────────────
console.log('Sinh file .mmd từ dữ liệu ứng dụng');

const SEQUENCES = [
  ['02-the-tuan-tu.mmd', 'card'],
  ['03-paypal-tuan-tu.mmd', 'paypal'],
  ['04-vi-dien-tu-tuan-tu.mmd', 'wallet'],
  ['05-vietqr-tuan-tu.mmd', 'vietqr'],
];

for (const [file, method] of SEQUENCES) {
  const flow = getFlow(method);
  const ctx = sampleContext(method);
  const { steps } = await simulate(flow, ctx, HAPPY_ANSWERS[method]);
  write(file, flowToSequence(flow, ctx, steps));
}

write('06-may-trang-thai.mmd', stateMachineToMermaid());

// Dòng tiền và phí của thẻ quốc tế: khách ở Mỹ trả 1.000.000 ₫ (quy đổi), cửa hàng nhận VND.
{
  const gross = 1_000_000;
  const fees = computeFees({ method: 'card', country: 'US', grossSettleMinor: gross });
  const v = (n) => formatMoney(n, 'VND');
  const by = (key) => fees.lines.find((l) => l.key === key)?.amountMinor ?? 0;
  let left = gross;
  const lines = ['flowchart LR'];
  lines.push(`  KH(["Khách ở Hoa Kỳ<br/>bị ghi nợ tương đương ${v(gross)}"])`);
  lines.push(`  ISS["Ngân hàng phát hành<br/>giữ interchange ${v(by('interchange'))}"]`);
  lines.push(`  NET{{"Mạng thẻ<br/>giữ phí ${v(by('scheme'))}"}}`);
  lines.push(`  ACQ["Acquirer + PSP<br/>giữ phí dịch vụ ${v(by('markup'))}<br/>và chênh lệch tỷ giá ${v(by('fx'))}"]`);
  lines.push(`  SHOP(["Cửa hàng nhận ${v(fees.netMinor)}<br/>(${(100 - fees.feePct * 100).toFixed(2).replace('.', ',')}% tổng tiền)"])`);
  lines.push(`  KH ==> |"${v(left)}"| ISS`);
  left -= by('interchange');
  lines.push(`  ISS ==> |"${v(left)}"| NET`);
  left -= by('scheme');
  lines.push(`  NET ==> |"${v(left)}"| ACQ`);
  lines.push(`  ACQ ==> |"${v(fees.netMinor)}"| SHOP`);
  lines.push('  classDef party fill:#FAF6EC,stroke:#2B1F17,stroke-width:1.5px,color:#2B1F17');
  lines.push('  classDef net fill:#E8DFEB,stroke:#7B5E86,stroke-width:1.5px,color:#2B1F17');
  lines.push('  classDef ok fill:#DCEBD6,stroke:#2F6B45,stroke-width:1.5px,color:#2B1F17');
  lines.push('  class KH,ISS,ACQ party');
  lines.push('  class NET net');
  lines.push('  class SHOP ok');
  write('09-dong-tien-va-phi.mmd', lines.join('\n') + '\n');
}

// ── 2. Workflow dạng bảng ───────────────────────────────────────────
console.log('Sinh content/WORKFLOWS.md');
writeFileSync(join(DIRS.content, 'WORKFLOWS.md'), await buildWorkflowsMarkdown(['card', 'wallet', 'paypal', 'vietqr']));

// ── 3. Xuất SVG + PNG ───────────────────────────────────────────────
console.log('Xuất SVG và PNG bằng Mermaid CLI');
const mmdc = join(root, 'node_modules', '.bin', 'mmdc');
if (!existsSync(mmdc)) {
  console.error('Chưa cài Mermaid CLI. Chạy: npm install');
  process.exit(1);
}

const puppeteerConfig = join(root, 'scripts', 'docs', 'puppeteer.config.json');
const files = readdirSync(diagramsDir).filter((f) => f.endsWith('.mmd')).sort();
let failed = 0;

for (const file of files) {
  const input = join(diagramsDir, file);
  const base = join(diagramsDir, file.replace(/\.mmd$/, ''));
  for (const [ext, extra] of [
    ['svg', []],
    ['png', ['--scale', '2']],
  ]) {
    try {
      execFileSync(
        mmdc,
        ['-i', input, '-o', `${base}.${ext}`, '-c', join(root, 'scripts', 'docs', 'mermaid.config.json'), '-p', puppeteerConfig, '-b', '#FAF6EC', ...extra],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
    } catch (error) {
      failed += 1;
      console.error(`  LỖI ${file} → ${ext}: ${String(error.stderr ?? error.message).split('\n').slice(0, 4).join(' ')}`);
    }
  }
  console.log(`  ${file} → svg, png`);
}

if (failed) {
  console.error(`\n${failed} lần xuất bị lỗi.`);
  process.exit(1);
}
console.log(`\nXong: ${files.length} sơ đồ trong content/diagrams/`);
