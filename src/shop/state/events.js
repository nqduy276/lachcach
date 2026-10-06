// Đếm hành vi mua sắm để dashboard có phễu chuyển đổi thật: xem sản phẩm, thêm giỏ, vào thanh toán, thanh toán xong
// hoặc thất bại. Chỉ lưu số đếm theo ngày trong localStorage của chính trình duyệt này; không có định danh,
// không gửi đi đâu và không ghi nội dung gì về khách.

const KEY = 'lachtach:events:v1';
const KEEP_DAYS = 120;

export const EVENT_NAMES = ['view', 'cart', 'checkout', 'paid', 'failed', 'quiz'];

/** Khóa ngày theo giờ địa phương: "2026-10-05". */
export const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function load(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Tạo bộ đếm; `storage` có thể thay bằng đối tượng giả trong test. */
export function createEvents(storage = globalThis.localStorage) {
  let days = load(storage);

  function save() {
    const keys = Object.keys(days).sort();
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete days[old];
    try {
      storage?.setItem(KEY, JSON.stringify(days));
    } catch {
      // Đầy bộ nhớ hoặc chế độ riêng tư: bỏ qua, dashboard chỉ thiếu số đếm.
    }
  }

  return {
    track(name, count = 1, date = new Date()) {
      if (!EVENT_NAMES.includes(name)) return;
      const key = dayKey(date);
      days[key] = { ...days[key], [name]: (days[key]?.[name] ?? 0) + count };
      save();
    },
    days: () => days,
    clear() {
      days = {};
      save();
    },
  };
}

export const events = createEvents();

// Khi có máy chủ, mỗi lượt đếm được gửi thêm lên cơ sở dữ liệu để dashboard thật có phễu chuyển đổi (xem main.js).
let sink = null;
export const setEventSink = (fn) => {
  sink = fn;
};
export const track = (name, count = 1) => {
  events.track(name, count);
  if (EVENT_NAMES.includes(name)) sink?.(name, count);
};
