// Sinh mã Mermaid và tài liệu workflow TỪ CHÍNH dữ liệu của ứng dụng (src/flows, src/domain/payment.js),
// để sơ đồ luôn khớp với những gì demo chạy.

import { sampleContext } from '../../src/domain/context.js';
import { STATE_LABELS, TRANSITIONS } from '../../src/domain/payment.js';
import { simulate } from '../../src/engine/player.js';
import { getFlow } from '../../src/flows/index.js';

// Câu trả lời của khách để đi hết đường thành công.
export const HAPPY_ANSWERS = {
  card: { otp: 'passed' },
  wallet: { biometric: 'passed' },
  paypal: { paypal: 'approved' },
  vietqr: { scan: 'paid' },
};

const clean = (text) => String(text).replace(/;/g, ',').replace(/#/g, '').replace(/\n/g, ' ');

const ARROWS = { request: '->>', response: '-->>', redirect: '-)', internal: '->>' };

/** Luồng → sequenceDiagram. */
export function flowToSequence(flow, ctx, steps) {
  const lines = ['sequenceDiagram', '  autonumber'];
  for (const lane of flow.lanes(ctx)) lines.push(`  participant ${lane.key} as ${clean(lane.name)}<br/>${clean(lane.sub)}`);

  const laneKeys = flow.lanes(ctx).map((l) => l.key);
  let currentPhase = null;
  const closePhase = () => currentPhase && lines.push('  end');

  for (const s of steps) {
    if (s.phase !== currentPhase) {
      closePhase();
      currentPhase = s.phase;
      const phase = flow.phases.find((p) => p.id === s.phase);
      const span = laneKeys.filter((k) => k === laneKeys[0] || k === laneKeys.at(-1));
      lines.push(`  rect rgba(74, 47, 208, 0.06)`);
      lines.push(`  Note over ${span[0]},${span.at(-1)}: ${clean(phase.title)}`);
    }
    lines.push(`  ${s.from}${ARROWS[s.kind] ?? '->>'}${s.to}: ${clean(s.label)}`);
  }
  closePhase();
  return lines.join('\n') + '\n';
}

/** Bảng chuyển trạng thái → stateDiagram-v2. */
export function stateMachineToMermaid() {
  const lines = ['stateDiagram-v2', '  direction LR', '  [*] --> CREATED: create'];
  for (const [from, events] of Object.entries(TRANSITIONS)) {
    if (from === 'INIT') continue;
    for (const [event, to] of Object.entries(events)) lines.push(`  ${from} --> ${to}: ${event}`);
  }
  for (const state of ['SETTLED', 'FAILED', 'CANCELLED']) lines.push(`  ${state} --> [*]`);
  for (const [state, label] of Object.entries(STATE_LABELS)) {
    if (state !== 'INIT') lines.push(`  ${state}: ${label}`);
  }
  return lines.join('\n') + '\n';
}

// ── Workflow dạng bảng ──────────────────────────────────────────────

const cell = (text) => String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

function stepTable(flow, ctx, steps) {
  const names = Object.fromEntries(flow.lanes(ctx).map((l) => [l.key, l.name]));
  const phases = Object.fromEntries(flow.phases.map((p) => [p.id, p.title]));
  const rows = steps.map((s, i) => {
    const arrow = s.from === s.to ? `${names[s.from]} (nội bộ)` : `${names[s.from]} → ${names[s.to]}`;
    return `| ${i + 1} | ${cell(phases[s.phase])} | ${cell(arrow)} | ${cell(s.label)} | ${cell(s.why)} | ${s.event ?? ''} |`;
  });
  return ['| # | Giai đoạn | Từ → Đến | Hành động | Ý nghĩa | Sự kiện trạng thái |', '|---|---|---|---|---|---|', ...rows].join('\n');
}

const VARIANTS = {
  card: [
    { name: 'Rủi ro thấp: xác thực ngầm (frictionless)', input: { pan: '4242424242424242' }, answers: {} },
    { name: 'Khách nhập sai OTP', input: { pan: '4000002760003184' }, answers: { otp: 'failed' } },
    { name: 'Ngân hàng từ chối (không đủ số dư)', input: { pan: '4000000000009995' }, answers: {} },
    { name: 'PSP chặn vì nghi gian lận', input: { pan: '4100000000000019' }, answers: {} },
  ],
  wallet: [
    { name: 'Khách hủy trên bảng thanh toán', input: {}, answers: { biometric: 'cancelled' } },
    { name: 'Thẻ trong ví bị từ chối (không đủ số dư)', input: { pan: '4000000000009995' }, answers: {} },
  ],
  paypal: [{ name: 'Khách hủy ở PayPal', input: {}, answers: { paypal: 'cancelled' } }],
  vietqr: [{ name: 'Mã QR hết hạn, khách không trả', input: {}, answers: { scan: 'expired' } }],
};

export async function buildWorkflowsMarkdown(methods) {
  const out = [
    '# Workflow của từng phương thức thanh toán',
    '',
    '> Tài liệu này được SINH TỰ ĐỘNG từ `src/flows/*` bằng `npm run diagrams`. Đừng sửa tay: hãy sửa luồng trong mã nguồn rồi chạy lại.',
    '',
    'Mỗi bảng là một đường đi từ lúc khách bấm "Thanh toán" đến lúc tiền về tài khoản cửa hàng. Sơ đồ tuần tự tương ứng nằm trong `content/diagrams/`.',
    '',
  ];

  for (const method of methods) {
    const flow = getFlow(method);
    const ctx = sampleContext(method);
    const happy = await simulate(flow, sampleContext(method), HAPPY_ANSWERS[method]);
    const happyIds = new Set(happy.steps.map((s) => s.id));

    out.push(`## ${flow.title}`, '', `### Đường thành công (${happy.steps.length} bước)`, '', stepTable(flow, ctx, happy.steps), '');

    for (const variant of VARIANTS[method] ?? []) {
      const vctx = sampleContext(method, variant.input);
      const result = await simulate(flow, vctx, variant.answers);
      const extra = result.steps.filter((s) => !happyIds.has(s.id));
      out.push(
        `### Nhánh khác: ${variant.name}`,
        '',
        `Trạng thái cuối: **${STATE_LABELS[result.state]}**. Các bước khác với đường thành công:`,
        '',
        stepTable(flow, vctx, extra),
        '',
      );
    }
  }
  return out.join('\n');
}
