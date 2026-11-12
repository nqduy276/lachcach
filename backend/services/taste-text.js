// Đọc yêu cầu bằng lời của khách ("cà phê đậm, ít chua, dưới 200k") thành bộ gu bằng từ khóa.
// Là phương án dự phòng khi không có AI, và là bước hiểu ý của lớp luật trong chatbot.

/** Bỏ dấu, chữ thường: "Cà phê đậm" → "ca phe dam". */
export const fold = (text) => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

/** `text` có chứa nguyên từ hoặc cụm từ `word` (không dính vào chữ khác) hay không. */
export const hasWord = (text, word) => new RegExp(`(?<![\\p{L}\\d])${word}(?![\\p{L}\\d])`, 'u').test(text);

const BUDGET = /(?:duoi|toi da|khong qua|ngan sach|khoang|tam|<)\s*(\d+(?:[.,]\d+)*)\s*(k|nghin|ngan|trieu|tr)?(?![\p{L}\d])/u;
const UNIT = { k: 1e3, nghin: 1e3, ngan: 1e3, tr: 1e6, trieu: 1e6 };

/** "dưới 200k", "ngân sách khoảng 700k", "không quá 200.000" → số đồng; không có ngân sách thì undefined. */
function budgetOf(t) {
  const m = t.match(BUDGET);
  if (!m) return undefined;
  const value = Number(m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
  return Math.round(UNIT[m[2]] ? value * UNIT[m[2]] : value < 1000 ? value * 1000 : value);
}

/** Rút gu của khách từ câu nói: "ca phe dam, it chua" → { kind, body, edge, sweet, aroma, brew, maxPriceVnd }. */
export function parseTaste(text) {
  const raw = String(text).normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  const t = fold(raw);
  const plain = raw === t; // khách gõ không dấu thì chấp nhận cả nghĩa khác của từ
  const has = (...words) => words.some((w) => hasWord(t, w));
  // Từ dễ nhầm khi bỏ dấu ("đậm" với "đảm bảo", "chua" với "chưa", "nhẹ" với "nhé") phải khớp đúng dấu.
  const says = (...words) => words.some((w) => hasWord(raw, w) || (plain && hasWord(t, fold(w))));
  const no = (words) => hasWord(t, `(?:khong|it|bot|dung|chang) (?:${words})`); // "không đắng", "ít đậm"

  const prefs = {};
  if (says('trà', 'ô long', 'shan tuyết', 'sen')) prefs.kind = 'tra';
  if (has('ca phe', 'cafe', 'coffee', 'phin', 'robusta', 'arabica')) prefs.kind = 'ca-phe';
  if ((says('đậm', 'mạnh', 'nặng') && !no('dam|manh|nang')) || (says('đắng') && !no('dang'))) prefs.body = 5;
  if (says('nhẹ', 'thanh', 'dịu') || no('dam|manh|dang')) prefs.body = 2;
  if (says('chua')) prefs.edge = says('ít chua', 'không chua', 'đừng chua') ? 1 : 4;
  if (says('ngọt')) prefs.sweet = 4;
  if (says('thơm', 'hương')) prefs.aroma = 4;
  if (has('phin')) prefs.brew = 'phin';
  const maxPriceVnd = budgetOf(t);
  if (maxPriceVnd) prefs.maxPriceVnd = maxPriceVnd;
  return prefs;
}
