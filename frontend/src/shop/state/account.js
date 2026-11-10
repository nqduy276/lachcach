// Tài khoản khách đang đăng nhập (cần máy chủ). Giữ hồ sơ trong bộ nhớ, báo cho giao diện khi đổi, và điền sẵn thông tin giao hàng.
// Mã đăng nhập nằm ở localStorage (xem api.account); đóng trình duyệt mở lại vẫn đăng nhập tới khi hết hạn 30 ngày hoặc bấm Đăng xuất.

import { api } from './api.js';
import { store } from './store.js';

let current = null;
let ready = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(current));

/** Điền thông tin giao hàng đã lưu vào biểu mẫu thanh toán, không đè lên chỗ khách đã nhập dở. */
function prefill(account) {
  const info = store.get().info ?? {};
  const patch = { email: account.email };
  for (const [key, value] of [
    ['fullName', account.fullName],
    ['phone', account.phone],
    ['address', account.address],
    ['city', account.city],
  ])
    if (value && !info[key]) patch[key] = value;
  store.actions.saveInfo(patch);
}

function adopt(account, token) {
  if (token) api.account.setToken(token);
  current = account;
  prefill(account);
  emit();
  return account;
}

export const accountStore = {
  get: () => current,
  /** Đã biết trạng thái đăng nhập chưa (sau khi hỏi máy chủ lần đầu). */
  isReady: () => ready,
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /** Gọi một lần khi mở trang: có mã đăng nhập cũ thì hỏi máy chủ xem còn hiệu lực không. */
  async init() {
    if (api.account.hasToken() && (await api.available())) {
      try {
        adopt((await api.account.me()).account);
      } catch (error) {
        if (error.status === 401) api.account.clearToken(); // mã hết hạn hoặc đã bị thu hồi
      }
    }
    ready = true;
    emit();
  },

  async login(email, password) {
    const { token, account } = await api.account.login(email, password);
    return adopt(account, token);
  },

  async register(payload) {
    const { token, account } = await api.account.register(payload);
    return adopt(account, token);
  },

  async logout() {
    try {
      await api.account.logout();
    } catch {
      // máy chủ không trả lời: vẫn xóa mã ở máy này
    }
    api.account.clearToken();
    current = null;
    emit();
  },

  async refresh() {
    if (!current) return null;
    try {
      current = (await api.account.me()).account;
      emit();
    } catch {
      // giữ bản cũ
    }
    return current;
  },

  async saveProfile(patch) {
    current = (await api.account.updateProfile(patch)).account;
    emit();
    return current;
  },
};
