// Biên nhận: xuất hiện khi ngân hàng chấp thuận, mang con dấu guilloche sinh từ mã duyệt.
// Sau quyết toán, biên nhận thêm bảng chia phí để thấy tiền đã đi về đâu.

import { STORE } from '#shared/data/catalog.js';
import { METHODS } from '#shared/data/methods.js';
import { STATE_LABELS } from '#shared/domain/payment.js';

import { fill, h } from '../common/dom.js';
import { guillocheGhost, guillocheSeal } from '../common/guilloche.js';
import { feeBar } from './feeBar.js';

/** Mã tham chiếu đặc trưng của từng phương thức, dùng làm hạt giống cho con dấu. */
function reference(ctx) {
  switch (ctx.method) {
    case 'paypal':
      return { label: 'Mã đơn PayPal', value: ctx.ids.paypalOrder, seal: ctx.ids.paypalOrder.slice(0, 6) };
    case 'vietqr':
      return { label: 'Mã giao dịch ngân hàng', value: ctx.ids.bankTxn, seal: ctx.ids.bankTxn.slice(-6) };
    default:
      return { label: 'Mã duyệt (DE38)', value: ctx.ids.authCode, seal: ctx.ids.authCode };
  }
}

const row = (label, value, strong = false) =>
  h('div', { class: 'receipt-row' }, h('dt', null, label), h('dd', { class: `num${strong ? ' is-strong' : ''}` }, value));

export function createReceipt() {
  const element = h('section', { class: 'receipt', 'aria-live': 'polite', 'aria-label': 'Biên nhận' });

  const empty = () =>
    element.replaceChildren(
      h(
        'div',
        { class: 'receipt-empty' },
        guillocheGhost('bien-nhan-trong', { size: 150 }),
        h('p', null, 'Biên nhận hiện ở đây khi ngân hàng chấp thuận.'),
        h('p', { class: 'muted small' }, 'Con dấu được sinh từ mã duyệt: mỗi giao dịch một họa tiết riêng.'),
      ),
    );
  empty();

  return {
    element,
    reset: empty,
    render({ ctx, state, failure }) {
      if (['INIT', 'CREATED', 'REQUIRES_ACTION'].includes(state)) return empty();

      const method = METHODS[ctx.method];

      if (state === 'FAILED' || state === 'CANCELLED') {
        element.replaceChildren(
          h(
            'div',
            { class: 'receipt-fail' },
            h('h3', null, state === 'FAILED' ? 'Giao dịch không hoàn tất' : 'Giao dịch đã hủy'),
            h('p', null, 'Không có khoản tiền nào bị thu và không có khoản giữ chỗ nào còn lại.'),
            failure && h('p', { class: 'muted' }, `Dừng ở bước: ${failure}`),
            h('dl', { class: 'receipt-rows' }, row('Đơn hàng', ctx.orderId), row('Phương thức', method.name), row('Số tiền', ctx.amountText)),
          ),
        );
        return;
      }

      const ref = reference(ctx);
      const settled = state === 'SETTLED';
      fill(
        element,
        h(
          'div',
          { class: 'receipt-ticket' },
          h(
            'header',
            { class: 'receipt-head' },
            h('div', null, h('h3', null, STORE.name), h('p', { class: 'muted small num' }, ctx.orderId)),
            guillocheSeal(ref.value, { size: 112, label: ref.seal }),
          ),
          h(
            'dl',
            { class: 'receipt-rows' },
            row('Trạng thái', STATE_LABELS[state], true),
            row('Phương thức', method.name),
            row('Khách trả', ctx.amountText),
            ctx.needsFx && row('Cửa hàng ghi nhận', ctx.settleText),
            row(ref.label, ref.value),
          ),
          h('p', { class: 'receipt-where' }, h('strong', null, 'Tiền đang ở đâu? '), method.moneyNotes[state] ?? ''),
        ),
        settled && ctx.fees && h('div', { class: 'receipt-fees' }, h('h4', null, 'Tiền đã chia như thế nào'), feeBar(ctx.fees, { compact: true })),
      );
    },
  };
}
