// Thông tin cửa hàng lấy từ máy chủ (GET /api/store): đang chạy chế độ trình diễn hay bán thật, thông tin pháp lý hiện ở chân trang,
// cách thanh toán khách dùng được và tài khoản nhận tiền chuyển khoản. Không có máy chủ thì cửa hàng ở chế độ trình diễn, trong trình duyệt.

import { api } from './api.js';

const DEFAULT = { mode: 'demo', persistent: false, profile: {}, payments: [], bank: null, orderExpireHours: 24, ready: true, issues: [] };

let current = DEFAULT;
const listeners = new Set();

export const storefront = {
  get: () => current,
  isLive: () => current.mode === 'live',
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** Gọi một lần khi mở trang, sau khi biết máy chủ có chạy. */
  async load() {
    try {
      current = { ...DEFAULT, ...(await api.store()) };
    } catch {
      current = DEFAULT;
    }
    document.documentElement.dataset.mode = current.mode;
    for (const fn of listeners) fn(current);
    return current;
  },
};
