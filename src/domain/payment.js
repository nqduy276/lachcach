// Máy trạng thái của một giao dịch thanh toán. Đây là NGUỒN DUY NHẤT cho vòng đời giao dịch:
// - engine/player.js dùng để kiểm tra mỗi bước của luồng có hợp lệ không,
// - scripts/docs/export-diagrams.mjs sinh sơ đồ trạng thái từ chính bảng này.

export const STATES = {
  INIT: 'INIT',
  CREATED: 'CREATED',
  REQUIRES_ACTION: 'REQUIRES_ACTION',
  AUTHORIZED: 'AUTHORIZED',
  CAPTURED: 'CAPTURED',
  SETTLED: 'SETTLED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
};

export const STATE_LABELS = {
  INIT: 'Chưa tạo',
  CREATED: 'Đã tạo đơn',
  REQUIRES_ACTION: 'Chờ khách xác thực',
  AUTHORIZED: 'Đã ủy quyền',
  CAPTURED: 'Đã ghi nhận',
  SETTLED: 'Đã quyết toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
};

export const STATE_HINTS = {
  CREATED: 'PSP đã tạo giao dịch, chưa có tiền nào di chuyển.',
  REQUIRES_ACTION: 'Cần khách làm thêm một việc (OTP, đăng nhập, sinh trắc học…).',
  AUTHORIZED: 'Ngân hàng đã đồng ý và giữ chỗ tiền. Tiền CHƯA chuyển sang cửa hàng.',
  CAPTURED: 'Cửa hàng đã yêu cầu thu tiền. Giao dịch được đưa vào lô quyết toán.',
  SETTLED: 'Tiền thực sự đã về tài khoản cửa hàng, đã trừ phí.',
  FAILED: 'Giao dịch bị từ chối. Không có khoản tiền nào bị thu.',
  CANCELLED: 'Khách hủy hoặc hết hạn. Không có khoản tiền nào bị thu.',
};

/** state → { sự kiện → state kế tiếp } */
export const TRANSITIONS = {
  INIT: { create: 'CREATED' },
  CREATED: { require_action: 'REQUIRES_ACTION', authorize: 'AUTHORIZED', fail: 'FAILED' },
  // capture trực tiếp: dành cho "push payment" (QR, chuyển khoản) — không có pha ủy quyền.
  REQUIRES_ACTION: { authorize: 'AUTHORIZED', capture: 'CAPTURED', fail: 'FAILED', cancel: 'CANCELLED' },
  AUTHORIZED: { capture: 'CAPTURED', cancel: 'CANCELLED' },
  CAPTURED: { settle: 'SETTLED' },
  SETTLED: {},
  FAILED: {},
  CANCELLED: {},
};

export const TERMINAL_STATES = ['SETTLED', 'FAILED', 'CANCELLED'];

/** Các trạng thái hiển thị trên thanh tiến trình (thứ tự "đường thẳng" của giao dịch thành công). */
export const HAPPY_PATH = ['CREATED', 'REQUIRES_ACTION', 'AUTHORIZED', 'CAPTURED', 'SETTLED'];

export function applyEvent(state, event) {
  const next = TRANSITIONS[state]?.[event];
  if (!next) throw new Error(`Sự kiện "${event}" không hợp lệ ở trạng thái ${state}`);
  return next;
}

export const canApply = (state, event) => Boolean(TRANSITIONS[state]?.[event]);
