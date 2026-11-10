// Việc shop làm sau khi khách thanh toán xong: giao hàng (capture), quyết toán, và mở lại giao dịch ở trang
// Cách hoạt động. Dùng bởi Hậu trường; trang đơn hàng của khách không hiện các nút này.

import { applyEvent } from '#shared/domain/payment.js';
import { FLOWS, getFlow } from '#shared/flows/index.js';

import { store } from '../state/store.js';

const isSimulated = (method) => method in FLOWS;

/** Khách chỉ cần biết đã thanh toán hay chưa; ba chặng chi tiết nằm ở Hậu trường. */
export const customerPaymentLabel = (state) => (['AUTHORIZED', 'CAPTURED', 'SETTLED'].includes(state) ? 'Đã thanh toán' : 'Chưa thanh toán');

/** Các nút điều khiển còn dùng được ở trạng thái hiện tại của đơn, đúng tên của từng phương thức. */
export function orderControls(order) {
  const state = order.payment.state;
  // Đơn bán thật (COD, chuyển khoản) không có luồng mô phỏng: được xử lý ở khu quản trị khi đăng nhập máy chủ.
  if (!isSimulated(order.payment.method)) return [];
  const flow = getFlow(order.payment.method);
  const label = (phase) => flow.phases.find((p) => p.id === phase)?.trigger;
  const controls = [];
  if (state === 'AUTHORIZED' && label('capture')) controls.push({ id: 'capture', label: label('capture'), primary: true });
  if (state === 'CAPTURED' && order.fulfillment === 'packing') controls.push({ id: 'ship', label: 'Giao cho đơn vị vận chuyển', primary: false });
  if (state === 'CAPTURED' && label('settle')) controls.push({ id: 'settle', label: label('settle'), primary: true });
  return controls;
}

/** Chạy một thao tác của shop trên đơn: cập nhật trạng thái thanh toán bằng đúng máy trạng thái của engine. */
export function runControl(order, id) {
  const { payment } = order;
  const move = (event, patch) => {
    const next = applyEvent(payment.state, event);
    store.actions.updateOrder(order.id, {
      ...patch,
      payment: { ...payment, state: next, history: [...payment.history, { state: next, at: new Date().toISOString() }] },
    });
  };
  if (id === 'capture') move('capture', { fulfillment: 'shipped' });
  else if (id === 'settle') move('settle', { fulfillment: 'delivered' });
  else if (id === 'ship') store.actions.updateOrder(order.id, { fulfillment: 'shipped' });
}

const REPLAY_PAN = { success: '4242424242424242', challenge: '4000002760003184', insufficient_funds: '4000000000009995', fraud: '4100000000000019' };

/** Mở đơn này ở trang Cách hoạt động để xem lại từng bước. Không lưu số thẻ: chỉ chọn thẻ thử cùng hành vi. */
export function replayOrder(order) {
  const ctx = order.payment.ctx;
  const data = {
    cart: Object.fromEntries(order.items.map((i) => [i.id, i.qty])),
    country: order.country,
    method: order.payment.method,
    pan: ctx.network?.id === 'mastercard' && ctx.behaviour === 'success' ? '5555555555554444' : (REPLAY_PAN[ctx.behaviour] ?? REPLAY_PAN.success),
    extras: [
      order.pricing.shippingVnd ? { label: `Vận chuyển (${order.shipping.label})`, vnd: order.pricing.shippingVnd } : null,
      order.pricing.discountVnd ? { label: `Giảm giá (${order.pricing.promo})`, vnd: -order.pricing.discountVnd } : null,
    ].filter(Boolean),
  };
  try {
    sessionStorage.setItem('lachtach:replay', JSON.stringify(data));
  } catch {
    // Không lưu được thì trang kia mở với giỏ hàng mặc định.
  }
  location.href = './cach-hoat-dong.html#/demo';
}
