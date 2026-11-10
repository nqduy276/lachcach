// Trạng thái đơn hàng khi cửa hàng bán thật (thanh toán khi nhận hàng và chuyển khoản), tính từ dữ liệu đơn. Hàm thuần, có test.

const PAID = new Set(['AUTHORIZED', 'CAPTURED', 'SETTLED']);

export const isLiveOrder = (order) => ['cod', 'bank'].includes(order?.payment?.method);

/** Đã nhận được tiền (chuyển khoản về, hoặc COD đã thu). */
export const isPaid = (order) => PAID.has(order?.payment?.state);

/** Đơn chuyển khoản còn đang chờ khách chuyển tiền. */
export const awaitingTransfer = (order) => order.payment.method === 'bank' && order.fulfillment === 'packing' && !isPaid(order);

/** Trạng thái một câu cho khách, kèm màu của nhãn (ok, warn, info, bad). */
export function liveStatus(order) {
  const { fulfillment, payment } = order;
  if (fulfillment === 'cancelled') return { label: 'Đã hủy', tone: 'bad' };
  if (fulfillment === 'delivered') return { label: 'Đã giao', tone: 'ok' };
  if (fulfillment === 'shipped') return { label: 'Đang giao hàng', tone: 'info' };
  if (awaitingTransfer(order)) return { label: 'Chờ chuyển khoản', tone: 'warn' };
  return { label: payment.method === 'bank' ? 'Đã nhận tiền, đang chuẩn bị' : 'Đang chuẩn bị hàng', tone: 'info' };
}
