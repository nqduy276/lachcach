// Lớp luật của trợ lý: nhận ý định bằng từ khóa rồi trả lời từ dữ liệu thật của cửa hàng (danh mục, phí giao hàng, mã giảm giá, cách pha,
// đơn của khách). Luôn chạy trước Gemini và là phương án dự phòng khi AI tắt hoặc lỗi. Hoàn tiền, khiếu nại và câu hỏi ngoài dữ liệu
// được chuyển sang trang Liên hệ cho nhân viên.

import { customerByEmail, customerStats, getOrder, listProducts, ordersOfCustomerId } from '#database/repositories/index.js';
import { PAID_STATES } from '#shared/commerce/analytics.js';
import { PROMOS, SHIPPING_ZONES } from '#shared/commerce/pricing.js';
import { BREWS } from '#shared/data/taste.js';

import { tierFor, TIERS } from './pricing.js';
import { recommendByTaste } from './recommend.js';
import { fold, hasWord, parseTaste } from './taste-text.js';

const ORDER_ID = /\bORD-[A-Z0-9]{6}\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const HOURS = '8 đến 21 giờ';
const FULFILLMENT = { packing: 'đang được chuẩn bị', shipped: 'đã giao cho đơn vị vận chuyển', delivered: 'đã giao thành công', cancelled: 'đã hủy' };
const START = ['Gợi ý cà phê đậm', 'Phí giao hàng', 'Các cách thanh toán', 'Mã giảm giá', 'Kiểm tra đơn hàng'];
const BREW_OF = [
  ['am', ['tra', 'am', 'ham']],
  ['pour', ['pour', 'pheu']],
  ['lanh', ['lanh', 'cold brew']],
  ['loc', ['tui loc']],
];

export const money = (n) => `${n.toLocaleString('vi-VN')} ₫`;
export const productCard = (p, reason = '') => ({ id: p.id, name: p.name, spec: p.spec, priceVnd: p.priceVnd, reason });
const say = (intent, reply, extra = {}) => ({ intent, reply, cards: [], suggestions: START.slice(0, 4), ...extra });
const firstName = (fullName) =>
  String(fullName ?? '')
    .trim()
    .split(/\s+/)
    .at(-1);

function myOrders({ db, email }) {
  const customer = customerByEmail(db, email);
  const orders = customer ? ordersOfCustomerId(db, customer.id, 3) : [];
  if (!orders.length)
    return say('my-orders', 'Tài khoản của bạn chưa có đơn nào. Bạn chọn món rồi đặt thử nhé, mình có thể gợi ý theo gu.', {
      suggestions: ['Gợi ý cà phê đậm', 'Gợi ý trà thanh nhẹ', 'Phí giao hàng'],
    });
  const line = (o) => `${o.id} (${FULFILLMENT[o.fulfillment] ?? o.fulfillment}, ${money(o.pricing.totalVnd)})`;
  const head = orders.length > 1 ? `${orders.length} đơn gần nhất của bạn` : 'Đơn gần nhất của bạn';
  return say('my-orders', `${head}: ${orders.map(line).join('; ')}. Xem đầy đủ ở trang Tài khoản.`, {
    suggestions: ['Phí giao hàng', 'Mã giảm giá', 'Gợi ý cà phê đậm'],
  });
}

function orderStatus(c) {
  const id = c.raw.match(ORDER_ID)?.[0].toUpperCase();
  if (!id && c.email) return myOrders(c);
  if (!id) {
    return say(
      'order-ask',
      'Bạn gửi giúp mã đơn (dạng ORD-XXXXXX) và email đã dùng khi đặt, mình sẽ kiểm tra ngay. Đăng nhập thì mình xem được các đơn của bạn luôn.',
      {
        suggestions: ['ORD-ABC123'],
      },
    );
  }
  const email = c.raw.match(EMAIL)?.[0] ?? c.email;
  if (!email) return say('order-ask', `Mình thấy mã ${id}. Bạn nhập thêm email đã dùng khi đặt để mình xác nhận đúng người nhé.`);

  const order = getOrder(c.db, id);
  if (!order || customerStats(c.db, email).customer?.id !== order.customerId) {
    return say('order-notfound', 'Mình không tìm thấy đơn khớp với mã và email này. Bạn kiểm tra lại giúp, hoặc gõ "nhân viên" để được người thật hỗ trợ.');
  }
  const { tracking, carrier } = order.shipment ?? {};
  const parts = [
    `Đơn ${order.id}: ${FULFILLMENT[order.fulfillment] ?? order.fulfillment}.`,
    `Tổng ${money(order.pricing.totalVnd)}, ${PAID_STATES.has(order.payment.state) ? 'đã thanh toán' : 'chưa thanh toán'}.`,
    tracking && `Mã vận đơn ${tracking}${carrier ? ` (${carrier})` : ''}.`,
    order.fulfillment !== 'cancelled' &&
      order.fulfillment !== 'delivered' &&
      `Dự kiến nhận ${order.shipping?.window ?? order.shipping?.days ?? 'trong vài ngày'}.`,
  ];
  return say('order-status', parts.filter(Boolean).join(' '));
}

const handoff = ({ store }) =>
  say(
    'handoff',
    `Việc này cần nhân viên xử lý. Bạn gửi câu hỏi ở trang Liên hệ, nhân viên sẽ trả lời qua email trong giờ làm việc (${store?.profile?.hours || HOURS}).`,
    { handoff: true },
  );

const greeting = ({ name }) =>
  say(
    'greeting',
    `Chào ${firstName(name) || 'bạn'}, mình là trợ lý Lách Tách. Mình gợi ý cà phê và trà theo gu, báo phí giao hàng, mã giảm giá và kiểm tra đơn giúp bạn.`,
  );

function shipping() {
  const { options, freeFromVnd } = SHIPPING_ZONES.domestic;
  return say(
    'shipping',
    `Lách Tách chỉ giao trong nước Việt Nam. Giao tiêu chuẩn ${options.standard.days}, ${money(options.standard.vnd)}; giao nhanh ${options.express.days}, ${money(options.express.vnd)}. Đơn từ ${money(freeFromVnd)} được miễn phí giao tiêu chuẩn. Cà phê được rang xay và giao đi trong 48 giờ.`,
  );
}

function payment({ store }) {
  if (store?.mode !== 'live') {
    return say(
      'payment',
      'Bạn trả được bằng thẻ Visa hoặc Mastercard, Apple Pay, Google Pay, VietQR (quét mã bằng ứng dụng ngân hàng) và PayPal. Giá niêm yết bằng đồng Việt Nam; riêng PayPal tính bằng USD theo tỷ giá của PayPal. Cửa hàng không lưu số thẻ của bạn.',
    );
  }
  if (!store.payments.length)
    return say('payment', 'Cửa hàng đang hoàn tất thiết lập thanh toán. Bạn quay lại sau ít phút, hoặc gõ "nhân viên" để được hỗ trợ.');
  const list = store.payments.map((m) => (m.feeVnd ? `${m.name} (phụ phí ${money(m.feeVnd)})` : m.name));
  return say('payment', `Bạn thanh toán bằng ${list.join(' hoặc ')}. Giá niêm yết bằng đồng Việt Nam.`);
}

function promo({ db, email }) {
  const codes = Object.values(PROMOS).map((p) => `${p.code} (${p.label.toLowerCase()})`);
  const tiers = TIERS.filter((t) => t.rate).map((t) => `${t.label} ${Math.round(t.rate * 100)}%`);
  const tier = email ? tierFor(customerStats(db, email).spendVnd) : null;
  const personal = tier
    ? ` Hiện bạn là ${tier.label}${tier.rate ? `, được giảm ${Math.round(tier.rate * 100)}% mỗi đơn` : ''}.`
    : ' Đăng nhập (hoặc tạo tài khoản) để nhận ưu đãi theo hạng và 5% cho đơn đầu tiên.';
  return say(
    'promo',
    `Mã đang có: ${codes.join(', ')}. Ngoài ra có ưu đãi theo hạng thành viên (${tiers.join(', ')}) và 30.000 ₫ khi bạn được bạn bè giới thiệu.${personal}`,
  );
}

function brew({ t }) {
  const key = BREW_OF.find(([, words]) => words.some((w) => hasWord(t, w)))?.[0] ?? 'phin';
  const b = BREWS[key];
  return say('brew', `${b.label}: ${b.tip} Tỷ lệ ${b.ratio}, ${b.temp}, ${b.time}.`);
}

const returns = () =>
  say(
    'returns',
    'Hàng lỗi do sản xuất hoặc vận chuyển được đổi hoặc hoàn tiền trong 14 ngày kể từ khi nhận. Cà phê và trà đã mở gói không đổi trả, trừ khi giao sai hoặc hỏng.',
  );

const giftKind = (p) => (fold(p.name).split(' ').includes('tra') ? 'tra' : 'ca-phe');

function gift({ products, prefs }) {
  const { kind, maxPriceVnd } = prefs;
  const gifts = products
    .filter((p) => p.category === 'qua' && (p.stock ?? 0) > 0 && (!maxPriceVnd || p.priceVnd <= maxPriceVnd))
    .sort((a, b) => Number(giftKind(b) === kind) - Number(giftKind(a) === kind));
  if (!gifts.length) return say('gift', 'Chưa có hộp quà nào trong ngân sách này. Bạn thử nới ngân sách, hoặc chọn cà phê hay trà rồi thêm thiệp viết tay.');
  return say('gift', 'Hộp quà ghép sẵn, có thiệp viết tay và gói chống va. Bạn có thể chọn:', { cards: gifts.slice(0, 3).map((p) => productCard(p, p.blurb)) });
}

function contact({ store }) {
  const p = store?.mode === 'live' ? store.profile : null;
  if (!p?.address)
    return say('contact', `Lách Tách bán hoàn toàn trực tuyến. Bạn gửi câu hỏi ở trang Liên hệ, nhân viên trả lời qua email trong giờ làm việc (${HOURS}).`);
  const facts = [
    p.address && `Địa chỉ: ${p.address}`,
    p.hours && `Giờ làm việc: ${p.hours}`,
    p.phone && `Điện thoại: ${p.phone}`,
    p.email && `Email: ${p.email}`,
  ];
  return say('contact', `${p.legalName || 'Lách Tách'}. ${facts.filter(Boolean).join('. ')}.`);
}

function productInfo({ matched }) {
  if (matched.length > 1) {
    const names = matched.map((p) => p.short).join(' và ');
    return say('product', `Bạn nhắc tới ${names}. Mỗi món một dòng để so sánh:`, { cards: matched.slice(0, 3).map((p) => productCard(p, p.blurb)) });
  }
  const [{ name, spec, priceVnd, origin, blurb, stock, ...rest }] = matched;
  const parts = [`${name} (${spec ?? ''}) giá ${money(priceVnd)}.`, origin && `Xuất xứ: ${origin}.`, blurb, (stock ?? 0) > 0 ? 'Còn hàng.' : 'Tạm hết hàng.'];
  return say('product', parts.filter(Boolean).join(' '), { cards: [productCard({ name, spec, priceVnd, ...rest })] });
}

function recommend({ db, email, prefs }) {
  const { items } = recommendByTaste(db, { prefs, email, limit: 3 });
  if (!items.length) return say('recommend-empty', 'Mình chưa tìm được món khớp yêu cầu này. Bạn thử nới ngân sách hoặc làm bài "Chọn gu" nhé.');
  const said = Object.keys(prefs).length ? 'Theo gu bạn vừa nói' : 'Mình gợi ý một vài món được nhiều người chọn';
  return say('recommend', `${said}, mình chọn được ${items.length} món:`, {
    cards: items.map((p) => productCard(p, p.reasons[0] ?? `Khớp ${p.score}%`)),
    suggestions: ['Phí giao hàng', 'Cách pha phin', 'Mã giảm giá'],
  });
}

const fallback = () =>
  say(
    'fallback',
    'Mình chưa hiểu rõ câu này. Bạn thử hỏi về gu cà phê hoặc trà, phí giao hàng, cách thanh toán, mã giảm giá, hoặc gõ "nhân viên" để được người thật hỗ trợ.',
  );

/** Các món câu nói nhắc tới: gọi đủ tên, hoặc gọi bằng từ đầu của tên nếu từ đó không xuất hiện ở món nào khác ("robusta", "shan"). */
function matchProducts(t, products) {
  const words = (p) => fold(`${p.short} ${p.name}`).split(' ');
  const head = (p) => fold(p.short).split(' ')[0];
  const alone = (p) => head(p).length > 3 && products.every((q) => q === p || !words(q).includes(head(p)));
  const tail = (p) => p.id.replace(/^(ca-phe|tra|qua)-/, '').replace(/-/g, ' '); // "tra-o-long" → "o long"
  const names = (p) => [p.short, p.name, p.id.replace(/-/g, ' '), tail(p).includes(' ') ? tail(p) : ''].map(fold);
  return products.filter((p) => names(p).some((n) => n.length > 3 && hasWord(t, n)) || (alone(p) && hasWord(t, head(p))));
}

const ORDER_WORDS = [
  'don hang',
  'theo doi don',
  'giao toi dau',
  'kiem tra don',
  'don cua toi',
  'don gan day',
  'lich su mua',
  'don da dat',
  'toi da dat',
  'toi da mua',
];

// Ý định xét theo thứ tự: câu khớp ý định đầu tiên thì dừng. Việc riêng tư hoặc cần người (đơn, nhân viên) đứng trước.
const INTENTS = [
  [(c) => ORDER_ID.test(c.raw) || c.has(...ORDER_WORDS), orderStatus],
  [(c) => c.has('nhan vien', 'nguoi that', 'khieu nai', 'hoan tien', 'phan nan', 'hotline', 'tu van vien'), handoff],
  [(c) => /^(xin )?(chao|hello|hi|alo|hey)\b/.test(c.t), greeting],
  [(c) => c.has('giao hang', 'giao di', 'ship', 'van chuyen', 'phi giao', 'bao lau', 'khi nao nhan', 'mien phi giao', 'may ngay', 'bao nhieu ngay'), shipping],
  [
    (c) =>
      c.has('thanh toan', 'tra tien', 'visa', 'mastercard', 'paypal', 'vietqr', 'apple pay', 'google pay', 'cod', 'chuyen khoan', 'qr') ||
      hasWord(c.raw.toLowerCase(), 'thẻ'),
    payment,
  ],
  [(c) => c.has('ma giam', 'khuyen mai', 'voucher', 'uu dai', 'giam gia', 'hang thanh vien', 'tich diem'), promo],
  [(c) => c.has('cach pha', 'cach ham', 'pha', 'ty le', 'nhiet do', 'bao nhieu do'), brew],
  [(c) => c.has('doi tra', 'tra hang', 'bao hanh'), returns],
  [(c) => c.has('qua tang', 'tang', 'hop qua', 'bieu') || hasWord(c.raw.toLowerCase(), 'quà'), gift],
  [(c) => c.has('dia chi cua hang', 'dia chi shop', 'cua hang o dau', 'shop o dau', 'gio mo cua', 'gio lam viec', 'so dien thoai'), contact],
  [(c) => c.matched.length, productInfo],
  [(c) => Object.keys(c.prefs).length || c.has('goi y', 'nen mua', 'tu van', 'chon giup', 'khong biet chon', 'hop gu'), recommend],
];

/**
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ message: string, email?: string, name?: string, store?: object|null }} input
 *   `email` và `name` là của tài khoản đang đăng nhập (do máy chủ xác định, không lấy từ thân yêu cầu); `store` là thông tin công khai
 *   của cửa hàng (chế độ, cách thanh toán, liên hệ).
 * @returns {{ intent: string, reply: string, cards: object[], suggestions: string[], handoff?: boolean }}
 */
export function ruleReply(db, { message, email = '', name = '', store = null }) {
  const raw = String(message ?? '').slice(0, 400);
  const t = fold(raw);
  if (!t) return say('empty', 'Bạn muốn hỏi gì về cà phê, trà hay đơn hàng của mình?');

  const products = listProducts(db);
  const c = { db, raw, t, email, name, store, products, prefs: parseTaste(raw), has: (...words) => words.some((w) => hasWord(t, w)) };
  c.matched = matchProducts(t, products);
  const [, answer = fallback] = INTENTS.find(([when]) => when(c)) ?? [];
  return answer(c);
}
