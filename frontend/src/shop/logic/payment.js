// Nối cửa hàng với engine thanh toán: chạy luồng của phương thức đã chọn, mở các cửa sổ xác thực khi cần
// (OTP, PayPal, Face ID, quét QR) và trả về kết quả. Khách chỉ thấy tiến trình bằng từ ngữ thường ngày;
// từng bước kỹ thuật được ghi vào Hậu trường (backstage-state.js) cho ai muốn xem.
//
// Cửa hàng dừng ở lúc ngân hàng ủy quyền hoặc tiền đã ghi nhận; hai bước còn lại (capture, quyết toán)
// do shop thực hiện sau, qua Hậu trường.

import { createPaymentContext } from '#shared/domain/context.js';
import { Player } from '#shared/engine/player.js';
import { getFlow } from '#shared/flows/index.js';

import { h } from '../../common/dom.js';
import { openGate } from '../../common/gates.js';
import { backstage } from '../state/backstage-state.js';
import { icon } from '../ui/icons.js';
import { visiblePhases } from './friendly.js';

const STEP_DELAY = 420;

function openProcessing(ctx, phases) {
  const dialog = h('dialog', { class: 'pay-dialog', 'aria-labelledby': 'pay-title' });
  dialog.addEventListener('cancel', (e) => e.preventDefault()); // không cho Esc đóng giữa chừng
  const body = h('div', { class: 'pay-body' });
  dialog.append(body);

  // Dựng một lần rồi chỉ cập nhật, để vòng quay và thanh tiến trình chạy liền mạch giữa các bước.
  const barFill = h('span', { style: { width: '8%' } });
  const bar = h(
    'div',
    { class: 'pay-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': 'Tiến trình thanh toán' },
    barFill,
  );
  const list = h('ol', { class: 'pay-phases' });
  const hint = h('p', { class: 'pay-step', 'aria-live': 'polite' }, 'Đang kết nối…');
  const progressView = [
    h('div', { class: 'pay-ring', 'aria-hidden': 'true' }),
    h('h2', { id: 'pay-title' }, 'Đang xử lý thanh toán'),
    h('p', { class: 'pay-sub' }, `${ctx.amountText} cho đơn hàng của bạn`),
    bar,
    list,
    hint,
    h('p', { class: 'muted small' }, 'Vui lòng không đóng trang. Ngân hàng hoặc PayPal có thể mở thêm cửa sổ để bạn xác nhận.'),
  ];
  body.replaceChildren(...progressView);
  document.body.append(dialog);
  dialog.showModal();

  const view = {
    progress({ current, done, hint: text }) {
      const pct = Math.round((done.size / Math.max(1, phases.length)) * 100);
      barFill.style.width = `${Math.max(8, pct)}%`;
      bar.setAttribute('aria-valuenow', String(pct));
      list.replaceChildren(
        ...phases.map((p) => {
          const state = done.has(p.id) ? 'done' : p.id === current ? 'active' : 'todo';
          return h(
            'li',
            { class: `is-${state}`, 'aria-current': state === 'active' ? 'step' : null },
            h('span', { class: 'pay-mark', 'aria-hidden': 'true' }, state === 'done' ? icon('check', { size: 14, stroke: 3 }) : null),
            p.title,
          );
        }),
      );
      if (text) hint.textContent = text;
    },
    success() {
      barFill.style.width = '100%';
      body.replaceChildren(
        h(
          'div',
          { class: 'pay-result is-ok' },
          h('span', { class: 'pay-badge' }, icon('check', { size: 34, stroke: 3 })),
          h('h2', { id: 'pay-title' }, 'Thanh toán thành công'),
          h('p', null, 'Đang mở đơn hàng của bạn…'),
        ),
      );
    },
    failure(message, onClose) {
      body.replaceChildren(
        h(
          'div',
          { class: 'pay-result is-bad' },
          h('span', { class: 'pay-badge' }, icon('close', { size: 34, stroke: 3 })),
          h('h2', { id: 'pay-title' }, 'Chưa thanh toán được'),
          h('p', null, message),
          h('p', { class: 'muted small' }, 'Không có khoản tiền nào bị thu. Bạn có thể thử lại hoặc chọn phương thức khác.'),
          h('button', { type: 'button', class: 'btn btn-primary', onClick: onClose }, 'Quay lại thanh toán'),
        ),
      );
      dialog.querySelector('button')?.focus();
    },
    close() {
      dialog.close();
      dialog.remove();
    },
  };
  view.progress({ current: null, done: new Set() });
  return view;
}

/**
 * @param {{ orderId: string, method: string, country: string, totalVnd: number, pan?: string }} input
 * @returns {Promise<{ ok: boolean, state: string, ctx: object, message?: string }>}
 */
export function processPayment(input) {
  return new Promise((resolve) => {
    const ctx = createPaymentContext(input);
    const flow = getFlow(ctx.method);
    const phases = visiblePhases(flow);
    const ui = openProcessing(ctx, phases);
    backstage.startRun({ ctx, title: flow.title, lanes: flow.lanes(ctx) });

    let current = null;
    let last = null;
    let number = 0;
    const done = new Set();
    let finished = false;

    const finish = (state, ok) => {
      if (finished) return;
      finished = true;
      backstage.endRun(ok ? 'done' : 'failed', state);
      if (ok) {
        if (current) done.add(current);
        ui.progress({ current: null, done, hint: 'Hoàn tất' });
        ui.success();
        setTimeout(() => {
          ui.close();
          resolve({ ok: true, state, ctx });
        }, 900);
      } else {
        const message = last?.payload?.message ?? 'Giao dịch bị từ chối.';
        ui.failure(message, () => {
          ui.close();
          resolve({ ok: false, state, ctx, message });
        });
      }
    };

    const hintFor = (phaseId) => phases.find((p) => p.id === phaseId)?.hint;

    const player = new Player({
      flow,
      ctx,
      delay: STEP_DELAY,
      hooks: {
        onStep: ({ step, state }) => {
          last = step;
          number += 1;
          backstage.logStep({ step, number, state });
          if (step.phase !== current) {
            if (current) done.add(current);
            current = step.phase;
          }
          ui.progress({ current, done, hint: hintFor(current) });
        },
        // Cửa sổ xác thực của bên thứ ba; gợi ý mã demo chỉ hiện khi Hậu trường đang mở.
        onGate: (step, c) => openGate(step, c, { hints: backstage.get().open }),
        // Gặp giai đoạn phải do shop kích hoạt (capture, quyết toán): khách đã xong phần của mình.
        onWaitPhase: () =>
          queueMicrotask(() => {
            player.stop();
            finish(player.state, true);
          }),
        onEnd: (state) => finish(state, !['FAILED', 'CANCELLED'].includes(state)),
      },
    });
    player.run();
  });
}
