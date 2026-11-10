// Che thông tin liên lạc trong văn bản người dùng gõ. Dùng ở hai nơi: trước khi gửi ra Gemini (kèm mã đơn, mã giới thiệu: services/gemini.js)
// và trước khi lưu lịch sử trò chuyện của khách đã đăng nhập (chỉ email và số điện thoại; mã đơn giữ lại vì khách cần đọc lại).

/** Che email và số điện thoại. */
export function redactContact(text) {
  return String(text ?? '')
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/(?<![\d.,])(?:\+?84|0)[\d .-]{8,12}\d(?!\d)/g, '[số điện thoại]');
}
