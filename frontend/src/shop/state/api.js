// Máy khách của API Lách Tách (backend/). Cửa hàng chạy được cả khi không có máy chủ (hosting tĩnh, mở thẳng thư mục dist):
// mọi lời gọi đều đi qua `available()`; không có máy chủ thì giao diện dùng bản tính trong trình duyệt như trước.
// `base` mặc định là cùng địa chỉ trang (Vite chuyển /api sang máy chủ khi chạy dev, máy chủ phục vụ luôn dist khi chạy thật);
// đặt VITE_API_BASE khi dựng nếu API nằm ở địa chỉ khác.

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const TOKEN_KEY = 'lachtach:admin-token';
const CUSTOMER_KEY = 'lachtach:customer-token';
const LEGACY_CHAT_KEY = 'lachtach:chat-session'; // bản cũ giữ mã phiên trò chuyện ở trình duyệt; nay lịch sử theo tài khoản nên xóa đi
const REF_KEY = 'lachtach:ref';

export function createApi({
  fetchFn = globalThis.fetch?.bind(globalThis),
  base = import.meta.env?.VITE_API_BASE ?? '',
  local = globalThis.localStorage,
  session = globalThis.sessionStorage,
} = {}) {
  let healthy = null;
  let checkedAt = 0;
  let health = null; // lần trả lời gần nhất của /api/health: có bật AI không, mô hình nào, hạn lưu lịch sử trò chuyện

  const safe = (store, fn, fallback = null) => {
    try {
      return fn(store);
    } catch {
      return fallback;
    }
  };

  async function request(method, path, body, { timeout = 6000, admin = false } = {}) {
    if (!fetchFn) throw new ApiError(0, 'no_fetch', 'Trình duyệt không hỗ trợ gọi máy chủ');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    // Quản trị dùng mã phiên quản trị; mọi lời gọi khác kèm mã đăng nhập của khách (nếu có) để máy chủ nhận ra tài khoản.
    const token = admin ? safe(session, (s) => s.getItem(TOKEN_KEY)) : safe(local, (s) => s.getItem(CUSTOMER_KEY));
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      const res = await fetchFn(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'http', data?.error?.message ?? `Lỗi ${res.status}`);
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(0, error?.name === 'AbortError' ? 'timeout' : 'network', 'Không kết nối được máy chủ');
    } finally {
      clearTimeout(timer);
    }
  }

  /** Máy chủ có đang chạy không? Kết quả "có" được nhớ; kết quả "không" được thử lại sau 30 giây. */
  async function available() {
    if (healthy === true) return true;
    if (healthy === false && Date.now() - checkedAt < 30_000) return false;
    try {
      const h = await request('GET', '/api/health', undefined, { timeout: 2500 });
      healthy = h?.ok === true;
      health = healthy ? h : null;
    } catch {
      healthy = false;
    }
    checkedAt = Date.now();
    return healthy;
  }

  safe(local, (st) => st.removeItem(LEGACY_CHAT_KEY));

  const api = {
    available,
    request,
    base,
    /** Có Gemini phía máy chủ không (chỉ đúng sau khi `available()` đã chạy). */
    ai: () => Boolean(health?.ai?.enabled),
    /** Thông tin cửa hàng: chế độ (demo hoặc bán thật), thông tin pháp lý, cách thanh toán, tài khoản nhận tiền. */
    store: () => request('GET', '/api/store'),
    products: () => request('GET', '/api/products'),
    reviews: (id) => request('GET', `/api/products/${encodeURIComponent(id)}/reviews`),
    writeReview: (id, review) => request('POST', `/api/products/${encodeURIComponent(id)}/reviews`, review),
    contact: (message) => request('POST', '/api/contact', message),
    cancelOrder: (id, email, reason = '') => request('POST', `/api/orders/${encodeURIComponent(id)}/cancel`, { email, reason }),
    quote: (payload) => request('POST', '/api/quote', payload),
    createOrder: (payload) => request('POST', '/api/orders', payload, { timeout: 10_000 }),
    order: (id, email) => request('GET', `/api/orders/${encodeURIComponent(id)}?email=${encodeURIComponent(email)}`),
    event: (name, count = 1) => request('POST', '/api/events', { name, count }, { timeout: 3000 }),
    recommendTaste: (prefs) => request('POST', '/api/recommend/taste', { prefs }),
    /** Khách kể bằng lời; máy chủ hiểu bằng Gemini (hoặc luật nếu không có AI) rồi xếp hạng bằng thuật toán. */
    recommendText: (text) => request('POST', '/api/recommend/taste', { text }, { timeout: 12_000 }),
    alsoBought: (id) => request('GET', `/api/recommend/also-bought/${encodeURIComponent(id)}`),
    /** Khách đã đăng nhập: máy chủ lưu lịch sử theo tài khoản. Chưa đăng nhập: không lưu gì, `context` là vài lượt gần nhất giữ trong bộ nhớ trang. */
    chat: (message, context = []) => request('POST', '/api/chat', { message, context }, { timeout: 15_000 }),
    chatHistory: () => request('GET', '/api/chat/history'),
    clearChatHistory: () => request('DELETE', '/api/chat/history'),
    /** Số ngày máy chủ giữ lịch sử trò chuyện của khách đã đăng nhập (chỉ đúng sau khi `available()` đã chạy). */
    chatRetentionDays: () => health?.chat?.retentionDays ?? 30,
    share: (productId, channel, ref = '') => request('POST', '/api/share', { productId, channel, ref }, { timeout: 3000 }),
    feedUrl: (name) => `${base}/api/feeds/${name}`,
    shareUrl: (id, ref = '') =>
      `${base || (typeof location !== 'undefined' ? location.origin : '')}/share/${encodeURIComponent(id)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`,

    /** Mã giới thiệu từ đường dẫn bạn bè gửi (?ref=LT-XXXXXX), nhớ lại để áp dụng ở đơn đầu tiên. */
    captureRef(search = typeof location !== 'undefined' ? location.hash + location.search : '') {
      const code = /[?&]ref=(LT-[A-Z0-9]{6})\b/.exec(search)?.[1];
      if (code) safe(local, (s) => s.setItem(REF_KEY, code));
      return code ?? null;
    },
    ref: () => safe(local, (s) => s.getItem(REF_KEY)) ?? '',
    clearRef: () => safe(local, (s) => s.removeItem(REF_KEY)),

    /** Tài khoản khách: mã đăng nhập lưu trong trình duyệt (localStorage), máy chủ chỉ giữ bản băm của mã. */
    account: {
      hasToken: () => Boolean(safe(local, (s) => s.getItem(CUSTOMER_KEY))),
      setToken: (token) => safe(local, (s) => s.setItem(CUSTOMER_KEY, token)),
      clearToken: () => safe(local, (s) => s.removeItem(CUSTOMER_KEY)),
      register: (payload) => request('POST', '/api/auth/register', payload),
      login: (email, password) => request('POST', '/api/auth/login', { email, password }),
      logout: () => request('POST', '/api/auth/logout', {}),
      emailStatus: (email) => request('POST', '/api/auth/email-status', { email }),
      me: () => request('GET', '/api/auth/me'),
      updateProfile: (patch) => request('PATCH', '/api/auth/me', patch),
      orders: () => request('GET', '/api/auth/orders'),
    },

    admin: {
      hasToken: () => Boolean(safe(session, (s) => s.getItem(TOKEN_KEY))),
      async login(password) {
        const { token } = await request('POST', '/api/admin/login', { password });
        safe(session, (s) => s.setItem(TOKEN_KEY, token));
      },
      async logout() {
        try {
          await request('POST', '/api/admin/logout', {}, { admin: true });
        } finally {
          safe(session, (s) => s.removeItem(TOKEN_KEY));
        }
      },
      data: () => request('GET', '/api/admin/data', undefined, { admin: true, timeout: 15_000 }),
      products: () => request('GET', '/api/admin/products', undefined, { admin: true }),
      analytics: (days = 30) => request('GET', `/api/admin/analytics?days=${days}`, undefined, { admin: true }),
      orderAction: (id, action, extra = {}) => request('PATCH', `/api/admin/orders/${encodeURIComponent(id)}`, { action, ...extra }, { admin: true }),
      settings: () => request('GET', '/api/admin/settings', undefined, { admin: true }),
      saveSettings: (patch) => request('PUT', '/api/admin/settings', patch, { admin: true }),
      messages: () => request('GET', '/api/admin/messages', undefined, { admin: true }),
      handleMessage: (id, handled) => request('PATCH', `/api/admin/messages/${id}`, { handled }, { admin: true }),
      reviews: () => request('GET', '/api/admin/reviews', undefined, { admin: true }),
      removeReview: (id) => request('DELETE', `/api/admin/reviews/${id}`, undefined, { admin: true }),
      upload: (dataUrl) => request('POST', '/api/admin/uploads', { dataUrl }, { admin: true, timeout: 30_000 }),
      audit: () => request('GET', '/api/admin/audit', undefined, { admin: true }),
      /** Tải bản sao lưu cơ sở dữ liệu (cần mã quản trị trong tiêu đề nên không dùng liên kết thường). */
      async backup() {
        const token = safe(session, (s) => s.getItem(TOKEN_KEY));
        const res = await fetchFn(`${base}/api/admin/backup`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new ApiError(res.status, 'http', (await res.json().catch(() => null))?.error?.message ?? `Lỗi ${res.status}`);
        return res.blob();
      },
      saveProduct: (id, patch) => request('PUT', `/api/admin/products/${encodeURIComponent(id)}`, patch, { admin: true }),
      addProduct: (product) => request('POST', '/api/admin/products', product, { admin: true }),
      removeProduct: (id) => request('DELETE', `/api/admin/products/${encodeURIComponent(id)}`, undefined, { admin: true }),
      seedDemo: () => request('POST', '/api/admin/demo', {}, { admin: true, timeout: 30_000 }),
      clearDemo: () => request('DELETE', '/api/admin/demo', undefined, { admin: true }),
    },
  };
  return api;
}

export const api = createApi();
