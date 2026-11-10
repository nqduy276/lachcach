// Trạng thái của cửa hàng: giỏ hàng, yêu thích, đơn hàng. Cửa hàng chỉ giao trong nước Việt Nam nên `country` luôn là 'VN'. Lưu trong localStorage của trình duyệt
// (không có server). Mọi thay đổi đi qua `actions` để giao diện chỉ cần `subscribe`.

import { track } from '#shared/commerce/events.js';
import { lineKey } from '#shared/commerce/pricing.js';

const KEY = 'lachtach:v1';
const MAX_ORDERS = 30;

const defaults = () => ({
  cart: [], // { id, variant, qty }
  wishlist: [], // id sản phẩm
  orders: [],
  country: 'VN',
  promo: '',
  shipping: 'standard',
  info: {}, // thông tin giao hàng đang nhập dở
});

function load(storage) {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw);
    // Bản lưu cũ có thể còn nước khác (khi cửa hàng từng giao quốc tế): luôn đưa về Việt Nam.
    return { ...defaults(), ...parsed, country: 'VN' };
  } catch {
    return defaults();
  }
}

/** Tạo kho mới; `storage` có thể thay bằng đối tượng giả trong test. */
export function createStore(storage = globalThis.localStorage) {
  let state = load(storage);
  const listeners = new Set();

  function set(patch) {
    state = { ...state, ...patch };
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      // Chế độ riêng tư hoặc đầy bộ nhớ: vẫn chạy bình thường, chỉ không lưu được.
    }
    for (const fn of listeners) fn(state);
  }

  const actions = {
    addToCart(id, variant = '', qty = 1) {
      track('cart');
      const key = lineKey(id, variant);
      const existing = state.cart.find((l) => lineKey(l.id, l.variant) === key);
      set({
        cart: existing ? state.cart.map((l) => (l === existing ? { ...l, qty: Math.min(99, l.qty + qty) } : l)) : [...state.cart, { id, variant, qty }],
      });
    },
    setQty(key, qty) {
      set({ cart: state.cart.map((l) => (lineKey(l.id, l.variant) === key ? { ...l, qty: Math.max(1, Math.min(99, qty)) } : l)) });
    },
    removeLine(key) {
      set({ cart: state.cart.filter((l) => lineKey(l.id, l.variant) !== key) });
    },
    clearCart() {
      set({ cart: [], promo: '' });
    },
    toggleWish(id) {
      set({ wishlist: state.wishlist.includes(id) ? state.wishlist.filter((x) => x !== id) : [...state.wishlist, id] });
    },
    setPromo: (promo) => set({ promo }),
    setShipping: (shipping) => set({ shipping }),
    saveInfo: (patch) => set({ info: { ...state.info, ...patch } }),
    addOrder(order) {
      set({ orders: [order, ...state.orders].slice(0, MAX_ORDERS) });
    },
    updateOrder(id, patch) {
      set({ orders: state.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
    },
  };

  return {
    get: () => state,
    actions,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const store = createStore();
