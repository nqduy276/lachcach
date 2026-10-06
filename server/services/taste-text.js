// Đọc yêu cầu bằng lời của khách ("cà phê đậm, ít chua, dưới 200k") thành bộ gu bằng luật từ khóa.
// Là phương án dự phòng khi không có AI, và cũng là bước hiểu ý của trợ lý theo luật. Chấp nhận tiếng Việt có và không dấu.

/** Bỏ dấu, chữ thường: "Cà phê đậm" → "ca phe dam". */
export const fold = (text) =>
  String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const has = (t, ...words) => words.some((w) => t.includes(w));
const BUDGET = /(?:duoi|toi da|khong qua|<)\s*(\d{2,4})\s*(k|nghin|ngan|000)?/;

/** Rút gu của khách từ câu nói đã bỏ dấu: "ca phe dam, it chua" → { kind, body, edge, ... }. */
export function parseTaste(t) {
  const prefs = {};
  if (has(t, 'tra ', 'tra,', ' tra', 'tra.') || t === 'tra' || has(t, 'o long', 'shan tuyet', 'sen')) prefs.kind = 'tra';
  if (has(t, 'ca phe', 'cafe', 'coffee', 'phin', 'robusta', 'arabica')) prefs.kind = 'ca-phe';
  if (has(t, 'dam', 'manh', 'dang', 'nang')) prefs.body = 5;
  if (has(t, 'nhe', 'thanh', 'diu')) prefs.body = 2;
  if (has(t, 'chua')) prefs.edge = has(t, 'it chua', 'khong chua', 'dung chua') ? 1 : 4;
  if (has(t, 'ngot', 'hau ngot')) prefs.sweet = 4;
  if (has(t, 'thom', 'huong')) prefs.aroma = 4;
  if (has(t, 'phin')) prefs.brew = 'phin';
  const budget = t.match(BUDGET);
  if (budget) {
    const n = Number(budget[1]);
    prefs.maxPriceVnd = budget[2] === '000' || n >= 1000 ? n * (n >= 1000 ? 1 : 1000) : n * 1000;
  }
  return prefs;
}
