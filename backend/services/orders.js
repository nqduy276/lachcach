// Vòng đời đơn hàng ở chế độ bán thật (thanh toán khi nhận hàng và chuyển khoản), do chủ cửa hàng điều khiển ở khu quản trị:
//
//   đặt hàng ──► (chuyển khoản) nhận được tiền ──► giao cho vận chuyển (mã vận đơn) ──► đã giao
//        │                                              ▲
//        └────────────── (COD) giao hàng, thu tiền ─────┘ khi giao thì thu tiền và quyết toán
//   Hủy: trước khi giao. Hủy trả lại tồn kho; đơn đã nhận tiền được đánh dấu cần hoàn tiền thủ công.
//   Đơn chuyển khoản không thấy tiền sau ORDER_EXPIRE_HOURS giờ thì tự hủy (expireUnpaidOrders).
//
// Trạng thái thanh toán dùng đúng máy trạng thái của dự án (shared/domain/payment.js): chờ khách chuyển khoản hoặc chờ thu tiền
// khi giao là REQUIRES_ACTION, nhận được tiền là CAPTURED, đã giao xong là SETTLED. Các phương thức mô phỏng (thẻ, PayPal, ví,
// VietQR demo) giữ nguyên cách cũ: capture rồi giao, settle rồi đã giao.

import { getOrder, restockOrder, unpaidBankOrderIds, updateOrder } from '#database/repositories/index.js';
import { applyEvent, canApply } from '#shared/domain/payment.js';

import { HttpError } from '../http/core.js';
import { clean, LIVE_METHODS } from '../http/validate.js';

export const isLiveMethod = (method) => LIVE_METHODS.includes(method);

const conflict = (message) => new HttpError(409, 'bad_state', message);
const entry = (state, at, extra = {}) => ({ state, at, ...extra });

function move(order, event, at, extra) {
  const state = applyEvent(order.payment.state, event);
  return { ...order, payment: { ...order.payment, state, history: [...(order.payment.history ?? []), entry(state, at, extra)] } };
}

/** Hủy một đơn chưa giao: trả tồn kho, đánh dấu đã hủy; đơn đã nhận tiền cần hoàn tiền thủ công. */
export function cancelOrder(db, id, { reason = '', by = 'admin', now = new Date() } = {}) {
  const order = getOrder(db, id);
  if (!order) throw new HttpError(404, 'not_found', 'Không có đơn này');
  if (order.fulfillment !== 'packing') throw conflict(order.fulfillment === 'cancelled' ? 'Đơn này đã hủy' : 'Đơn đã giao cho vận chuyển, không hủy được');
  const at = now.toISOString();
  const updated = updateOrder(db, id, (o) => {
    const paid = ['CAPTURED', 'SETTLED'].includes(o.payment.state);
    const state = 'CANCELLED';
    return {
      ...o,
      fulfillment: 'cancelled',
      cancel: { at, by, reason: clean(reason, 200), refundDue: paid },
      payment: { ...o.payment, state, history: [...(o.payment.history ?? []), entry(state, at, paid ? { refundDue: true } : {})] },
    };
  });
  restockOrder(db, id);
  return updated;
}

/** Đơn chuyển khoản quá hạn mà chưa thấy tiền: tự hủy và trả tồn kho. Trả về số đơn đã hủy. */
export function expireUnpaidOrders(db, { now = Date.now(), hours = 24 } = {}) {
  const cutoff = new Date(now - hours * 3600_000).toISOString();
  const rows = unpaidBankOrderIds(db, cutoff);
  for (const { id } of rows) cancelOrder(db, id, { reason: `Quá ${hours} giờ chưa nhận được tiền chuyển khoản`, by: 'hệ thống', now: new Date(now) });
  return rows.length;
}

function liveAction(db, order, body, now) {
  const at = now.toISOString();
  const { id, payment } = order;
  switch (body.action) {
    case 'capture':
      if (!canApply(payment.state, 'capture') || order.fulfillment === 'cancelled') throw conflict('Đơn này không ở trạng thái chờ nhận tiền');
      return updateOrder(db, id, (o) => move(o, 'capture', at, { note: payment.method === 'bank' ? 'Đã nhận tiền chuyển khoản' : 'Đã thu tiền' }));
    case 'ship': {
      if (order.fulfillment !== 'packing') throw conflict('Đơn không ở bước chuẩn bị hàng');
      if (payment.method === 'bank' && payment.state !== 'CAPTURED') throw conflict('Chưa nhận được tiền chuyển khoản nên chưa giao hàng');
      const shipment = { carrier: clean(body.carrier, 40), tracking: clean(body.tracking, 60), shippedAt: at };
      return updateOrder(db, id, (o) => ({ ...o, fulfillment: 'shipped', shipment }));
    }
    case 'deliver':
      if (order.fulfillment !== 'shipped') throw conflict('Đơn chưa giao cho vận chuyển');
      return updateOrder(db, id, (o) => {
        let next = { ...o, fulfillment: 'delivered' };
        if (canApply(next.payment.state, 'capture')) next = move(next, 'capture', at, { note: 'Thu tiền khi giao hàng' });
        if (canApply(next.payment.state, 'settle')) next = move(next, 'settle', at);
        return next;
      });
    case 'cancel':
      return cancelOrder(db, id, { reason: body.reason, now });
    default:
      throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ (capture, ship, deliver, cancel, note)');
  }
}

function demoAction(db, order, body, now) {
  const at = now.toISOString();
  const { id, payment } = order;
  if (body.action === 'ship') return updateOrder(db, id, (o) => ({ ...o, fulfillment: 'shipped' }));
  const event = { capture: 'capture', settle: 'settle' }[body.action];
  if (!event) throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ (capture, ship, settle)');
  if (!canApply(payment.state, event)) throw conflict(`Không thể ${body.action} khi đơn đang ở trạng thái ${payment.state}`);
  return updateOrder(db, id, (o) => ({ ...move(o, event, at), fulfillment: event === 'capture' ? 'shipped' : 'delivered' }));
}

/** Một thao tác của chủ cửa hàng lên đơn. Ghi chú nội bộ dùng chung cho mọi phương thức. */
export function adminOrderAction(db, id, body, { now = new Date() } = {}) {
  const order = getOrder(db, id);
  if (!order) throw new HttpError(404, 'not_found', 'Không có đơn này');
  if (body.action === 'note') {
    const text = clean(body.note, 500);
    if (!text) throw new HttpError(400, 'invalid', 'Ghi chú trống');
    return updateOrder(db, id, (o) => ({ ...o, notes: [...(o.notes ?? []), { at: now.toISOString(), text }] }));
  }
  return (isLiveMethod(order.payment.method) ? liveAction : demoAction)(db, order, body, now);
}

/** Bản đơn gửi cho khách: bỏ ghi chú nội bộ và các trường chỉ dành cho máy chủ. */
export function publicOrder(order) {
  const { customerId: _c, sample: _s, notes: _n, ...safe } = order;
  return safe;
}
