// Kho sản phẩm của cửa hàng. Dữ liệu gốc nằm ở data/catalog.js; quản trị viên có thể sửa giá, tồn kho, ẩn hiện,
// thêm hoặc xóa món. Những thay đổi này lưu trong localStorage của trình duyệt (không có máy chủ) dưới dạng
// "lớp chồng" lên dữ liệu gốc, nên luôn có thể đặt lại về bản gốc.

import { priceCart } from '#shared/commerce/pricing.js';
import { CATEGORIES, PRODUCTS as BASE } from '#shared/data/catalog.js';

const KEY = 'lachtach:catalog:v1';

const emptyState = () => ({ edits: {}, added: [], removed: [] });

function load(storage) {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    return { ...emptyState(), ...parsed };
  } catch {
    return emptyState();
  }
}

/** Bỏ dấu tiếng Việt và ký tự lạ để làm mã sản phẩm: "Cà phê Cầu Đất" → "ca-phe-cau-dat". */
export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** Tạo kho; `storage` có thể thay bằng đối tượng giả trong test. */
export function createCatalog(storage = globalThis.localStorage) {
  let state = load(storage);
  const listeners = new Set();
  // Khi có máy chủ, danh mục từ cơ sở dữ liệu là bản đúng (giá, tồn kho, món thêm hoặc xóa); không lưu, nạp lại mỗi lần mở trang.
  let remote = null;

  function commit(next) {
    state = next;
    try {
      storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      // Chế độ riêng tư hoặc đầy bộ nhớ: vẫn chạy bình thường, chỉ không lưu được.
    }
    for (const fn of listeners) fn(state);
  }

  /** Tất cả sản phẩm (kể cả đang ẩn), theo thứ tự: bản gốc rồi các món thêm mới. */
  const local = () => [
    ...BASE.filter((p) => !state.removed.includes(p.id)).map((p) => ({ ...p, ...state.edits[p.id] })),
    ...state.added.map((p) => ({ ...p, ...state.edits[p.id] })),
  ];

  const all = () => (remote ? remote.map((r) => ({ ...(BASE.find((b) => b.id === r.id) ?? {}), ...r })) : local());

  function update(id, patch) {
    commit({ ...state, edits: { ...state.edits, [id]: { ...state.edits[id], ...patch } } });
  }

  return {
    /** Sản phẩm khách nhìn thấy: đang bán và chưa bị ẩn. */
    products: () => all().filter((p) => p.active),
    all,
    byId: (id) => all().find((p) => p.id === id),
    categories: () => CATEGORIES,

    update,

    add(input) {
      const base = slugify(input.name) || 'san-pham';
      let id = base;
      for (let n = 2; all().some((p) => p.id === id); n++) id = `${base}-${n}`;
      const product = { details: [], notes: [], brew: [], stock: 0, active: true, ...input, id, short: input.short || input.name };
      commit({ ...state, added: [...state.added, product] });
      return product;
    },

    remove(id) {
      if (state.added.some((p) => p.id === id)) {
        const { [id]: _drop, ...edits } = state.edits;
        commit({ ...state, added: state.added.filter((p) => p.id !== id), edits });
      } else {
        commit({ ...state, removed: [...state.removed, id] });
      }
    },

    /** Trừ (hoặc cộng) tồn kho khi có đơn: delta âm là bán ra. Không để tồn kho âm. */
    adjustStock(id, delta) {
      const p = all().find((x) => x.id === id);
      if (!p) return;
      update(id, { stock: Math.max(0, (p.stock ?? 0) + delta) });
    },

    /** Nạp danh mục từ máy chủ. Trả về true nếu giá, tồn kho hay danh sách món khác với bản đang dùng. */
    applyRemote(list) {
      const sig = (items) =>
        JSON.stringify(items.map((p) => [p.id, p.priceVnd, p.stock, p.active, p.name, p.photos?.length ?? 0, p.rating?.count ?? 0, p.sold ?? 0]).sort());
      const before = sig(all());
      remote = list; // null: quay về danh mục trong trình duyệt
      const changed = before !== sig(all());
      if (changed) for (const fn of listeners) fn(state);
      return changed;
    },

    /** Xóa mọi thay đổi, trở về dữ liệu gốc. */
    reset: () => commit(emptyState()),
    isModified: () => state.added.length > 0 || state.removed.length > 0 || Object.keys(state.edits).length > 0,

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const catalog = createCatalog();
export const products = () => catalog.products();
export const productById = (id) => catalog.byId(id);

/** Tính giỏ hàng trong trình duyệt theo kho sản phẩm hiện tại (có cả thay đổi của quản trị viên). */
export const priceLocalCart = (args) => priceCart({ lookup: productById, ...args });
