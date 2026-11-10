// Màn hình Demo: nối biểu mẫu thanh toán, bộ phát luồng và các khung hiển thị.
// Mọi logic thanh toán nằm ở shared/domain, shared/flows và shared/engine; file này chỉ điều phối giao diện.

import { createPaymentContext } from '#shared/domain/context.js';
import { randomOrderId } from '#shared/domain/ids.js';
import { Player } from '#shared/engine/player.js';
import { getFlow } from '#shared/flows/index.js';

import { h } from '../common/dom.js';
import { closeActiveGate, openGate } from '../common/gates.js';
import { createCheckout } from './checkout.js';
import { createDetail } from './detail.js';
import { createReceipt } from './receipt.js';
import { createSequence } from './sequence.js';
import { createStateBar } from './stateBar.js';

const STEP_DELAY = 720;

/** Đơn hàng vừa đặt ở cửa hàng (nếu có): đọc một lần rồi xóa để lần mở sau quay về giỏ mặc định. */
function readReplay() {
  try {
    const raw = sessionStorage.getItem('lachtach:replay');
    if (!raw) return undefined;
    sessionStorage.removeItem('lachtach:replay');
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function mountDemo(root) {
  let player = null;
  let flow = null;
  let ctx = null;
  let lanes = [];
  let mode = 'auto';
  let currentPhase = null;
  let waitingPhase = null;
  let failure = null;
  let number = 0;
  let visited = [];
  let played = [];

  const stateBar = createStateBar();
  const detail = createDetail();
  const receipt = createReceipt();
  const sequence = createSequence({ onSelect: (i) => showStep(i) });
  const replay = readReplay();
  const checkout = createCheckout({ onPay: start, initial: replay });

  // ── Điều khiển phía trên sơ đồ ──────────────────────────────────
  const nextBtn = h('button', { type: 'button', class: 'btn btn-small', disabled: true, onClick: () => player?.next() }, 'Bước tiếp');
  const resetBtn = h('button', { type: 'button', class: 'btn btn-small btn-quiet', disabled: true, onClick: () => reset() }, 'Làm lại');
  const modeButtons = [
    ['auto', 'Tự chạy'],
    ['manual', 'Từng bước'],
  ].map(([value, label]) =>
    h(
      'button',
      { type: 'button', class: 'seg', role: 'radio', 'aria-checked': String(value === mode), dataset: { mode: value }, onClick: () => setMode(value) },
      label,
    ),
  );
  const modeGroup = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Cách chạy' }, modeButtons);

  function setMode(next) {
    mode = next;
    for (const b of modeButtons) b.setAttribute('aria-checked', String(b.dataset.mode === mode));
    player?.setMode(mode);
  }

  // ── Hiển thị một bước ───────────────────────────────────────────
  const phaseTitle = (id) => flow?.phases.find((p) => p.id === id)?.title ?? '';

  function showStep(i) {
    const entry = played[i];
    if (entry) detail.show(entry.step, entry.number, lanes, phaseTitle(entry.step.phase));
  }

  function onStep({ step, state }) {
    if (waitingPhase) {
      waitingPhase.settle();
      waitingPhase = null;
    }
    if (step.phase !== currentPhase) {
      currentPhase = step.phase;
      sequence.addPhase(flow.phases.find((p) => p.id === step.phase));
    }
    number += 1;
    const i = sequence.addStep(step, number);
    played[i] = { step, number };
    showStep(i);

    if (step.event === 'fail' || step.event === 'cancel') failure = step.label;
    visited.push(state);
    stateBar.render(state, visited);
    receipt.render({ ctx, state, failure });
  }

  function onWaitPhase(phase) {
    currentPhase = phase.id;
    waitingPhase = sequence.addPhase(phase, { waiting: true, onContinue: () => player.continuePhase() });
  }

  function onEnd() {
    checkout.setBusy(false);
    nextBtn.disabled = true;
  }

  // ── Vòng đời một lần thanh toán ─────────────────────────────────
  function reset() {
    player?.stop();
    player = null;
    closeActiveGate();
    sequence.reset();
    detail.reset();
    receipt.reset();
    stateBar.render('INIT', []);
    checkout.setBusy(false);
    nextBtn.disabled = true;
    resetBtn.disabled = true;
    currentPhase = null;
    waitingPhase = null;
    failure = null;
    number = 0;
    visited = [];
    played = [];
  }

  async function start(values) {
    reset();
    ctx = createPaymentContext({ orderId: randomOrderId(), ...values });
    flow = getFlow(ctx.method);
    lanes = flow.lanes(ctx);
    sequence.start(lanes);
    checkout.setBusy(true);
    resetBtn.disabled = false;

    const run = new Player({
      flow,
      ctx,
      mode,
      delay: STEP_DELAY,
      hooks: {
        onStep,
        onWaitPhase,
        onEnd,
        onGate: (step, c) => openGate(step, c),
        onWait: (kind) => {
          nextBtn.disabled = kind !== 'step';
        },
      },
    });
    player = run;
    document.querySelector('.stage')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    await run.run();
  }

  // ── Bố cục ──────────────────────────────────────────────────────
  root.replaceChildren(
    h(
      'section',
      { class: 'demo' },
      h(
        'header',
        { class: 'demo-intro' },
        h('h1', null, 'Điều gì xảy ra sau khi bạn bấm Thanh toán?'),
        replay &&
          h(
            'p',
            { class: 'replay-note' },
            'Đơn hàng bạn vừa thanh toán ở cửa hàng đã được điền sẵn bên dưới. Bấm Thanh toán để xem nó đi qua từng bên như thế nào.',
          ),
        h(
          'p',
          null,
          'Chọn cách trả tiền và bấm Thanh toán. Mỗi tin nhắn giữa khách, cổng thanh toán, ngân hàng và mạng thẻ sẽ hiện theo đúng thứ tự, cho đến lúc tiền về tài khoản cửa hàng.',
        ),
      ),
      h(
        'div',
        { class: 'demo-grid' },
        h('div', { class: 'demo-side' }, checkout.element),
        h(
          'div',
          { class: 'stage' },
          h('div', { class: 'stage-bar' }, stateBar.element, h('div', { class: 'stage-controls' }, modeGroup, nextBtn, resetBtn)),
          sequence.element,
          h('div', { class: 'stage-bottom' }, detail.element, receipt.element),
        ),
      ),
    ),
  );

  return () => reset();
}
