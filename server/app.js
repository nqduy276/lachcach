// Máy chủ Lách Tách: API JSON, trang chia sẻ cho mạng xã hội và (khi đã dựng) phục vụ luôn giao diện trong dist/.
//   Công khai:  GET  /api/health, /api/products, /api/products/:id
//               POST /api/quote            báo giá có ưu đãi cá nhân
//               POST /api/orders           tạo đơn (máy chủ tự tính lại tiền)
//               GET  /api/orders/:id?email=  tra đơn của chính khách
//               POST /api/events           đếm hành vi (xem, thêm giỏ, ...)
//               POST /api/recommend/taste  (prefs hoặc text tự do), GET /api/recommend/also-bought/:id
//               POST /api/chat             trợ lý trò chuyện (luật, thêm Gemini nếu có GEMINI_API_KEY); chỉ lưu lịch sử cho khách đã đăng nhập
//   Tài khoản:  POST /api/auth/register|login|logout, GET|PATCH /api/auth/me, GET /api/auth/orders
//               GET|DELETE /api/chat/history  lịch sử trò chuyện của chính tài khoản (khách chưa đăng nhập: rỗng, không lưu)
//               (gửi "Authorization: Bearer <mã>"; báo giá, đơn hàng, trợ lý và gợi ý nhận ra khách đã đăng nhập)
//               POST /api/share, GET /share/:id, GET /api/feeds/products.json|facebook.csv
//   Quản trị:   POST /api/admin/login rồi gửi "Authorization: Bearer <mã>" cho
//               GET /api/admin/{data,analytics,orders,customers,products}, PATCH /api/admin/orders/:id,
//               POST|PUT|DELETE /api/admin/products, POST|DELETE /api/admin/demo

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { applyEvent, canApply } from '../src/domain/payment.js';
import { PRODUCTS } from '../src/data/catalog.js';
import { EVENT_NAMES, dayKey } from '../src/shop/state/events.js';
import { SHIPPING_ZONES } from '../src/shop/logic/pricing.js';
import { accountView, authenticate, bearerToken, createSession, customerFromRequest, register, requireCustomer, revokeSession } from './accounts.js';
import { deleteProduct, getProduct, listProducts, openDb, saveProduct, seedProducts, transaction } from './db.js';
import { HttpError, SECURITY_HEADERS, createAdminAuth, createRateLimiter, readJson, sendJson, sendText } from './http.js';
import { addReferral, addShare, bumpChatStat, bumpEvent, chatHistory, chatStats, clearChat, customerByCode, customerByEmail, customerStats, getOrder, insertOrder, listCustomers, listOrders, orderExists, ordersOfCustomerId, saveChatTurn, updateOrderState, updateProfile, upsertCustomer } from './repo.js';
import { RETENTION, cutoffIso } from './retention.js';
import { adminData, summary } from './services/analytics.js';
import { reply as chatReply } from './services/chatbot.js';
import { clearDemo, seedDemo } from './services/demo.js';
import { nextTier, quote, tierFor } from './services/pricing.js';
import { alsoBought, interpretRequest, recommendByTaste } from './services/recommend.js';
import { catalogCsv, catalogJson, sharePage } from './services/social.js';
import { clean, validCustomer, validEmail, validLines, validOrderId, validPayment, SHIPPING_IDS } from './validate.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.mmd': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };

/** Mã giảm cho khách giới thiệu bạn: dùng khi đơn đầu tiên của người được giới thiệu đã thanh toán. */
const PAID = new Set(['AUTHORIZED', 'CAPTURED', 'SETTLED']);

export function createApp({ db = openDb(':memory:'), adminPassword = 'lachtach-demo', publicDir = null, publicUrl = '', gemini = null, now = () => new Date(), chat = {} } = {}) {
  const keep = { ...RETENTION, ...chat }; // hạn lưu và số tin tối đa của lịch sử trò chuyện (server/retention.js)
  seedProducts(db, PRODUCTS);
  const limit = createRateLimiter();
  const auth = createAdminAuth({ password: adminPassword });

  const originOf = (req) => {
    if (publicUrl) return publicUrl.replace(/\/$/, '');
    const host = String(req.headers.host ?? 'localhost').replace(/[^A-Za-z0-9.:-]/g, '');
    return `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${host}`;
  };

  // ── Xử lý từng tuyến ─────────────────────────────────────────────
  const publicProduct = (p) => {
    const { costVnd: _cost, ...rest } = p; // giá vốn không lộ ra ngoài
    return rest;
  };

  const routes = [];
  const route = (method, pattern, handler, opts = {}) => routes.push({ method, regex: new RegExp(`^${pattern.replace(/:([a-z]+)/g, '(?<$1>[^/]+)')}$`), handler, ...opts });

  route('GET', '/api/health', () => ({ ok: true, database: 'sqlite', products: listProducts(db).length, accounts: true, ai: { enabled: Boolean(gemini?.enabled), model: gemini?.enabled ? gemini.model : null }, chat: { retentionDays: keep.chatRetentionDays }, time: now().toISOString() }));

  // ── Tài khoản khách ──────────────────────────────────────────────
  const sessionResponse = (customer) => ({ token: createSession(db, customer.id, now().getTime()), account: accountView(db, customer) });

  route('POST', '/api/auth/register', async ({ body }) => {
    const email = validEmail(body.email);
    if (!email) throw new HttpError(400, 'invalid', 'Email không hợp lệ');
    const customer = await register(db, { email, password: String(body.password ?? ''), fullName: clean(body.fullName, 80), claimOrderId: clean(body.claimOrderId, 40).toUpperCase() });
    return { status: 201, body: sessionResponse(customer) };
  }, { bucket: 'auth-register', max: 15 });

  route('POST', '/api/auth/login', async ({ body }) => {
    const email = validEmail(body.email);
    if (!email) throw new HttpError(401, 'bad_credentials', 'Email hoặc mật khẩu không đúng');
    limit(`login-email:${email}`, 10, 15 * 60_000); // thử sai quá nhiều lần với cùng một email thì tạm khóa
    return sessionResponse(await authenticate(db, { email, password: body.password }));
  }, { bucket: 'auth-login', max: 20 });

  // Dùng ở bước thanh toán: email này đã có tài khoản chưa (để mời đăng nhập thay vì thanh toán rồi mới bị từ chối).
  route('POST', '/api/auth/email-status', ({ body }) => {
    const email = validEmail(body.email);
    if (!email) throw new HttpError(400, 'invalid', 'Email không hợp lệ');
    return { hasAccount: Boolean(customerByEmail(db, email)?.password_hash) };
  }, { bucket: 'auth-check', max: 20 });

  route('POST', '/api/auth/logout', ({ req }) => {
    const token = bearerToken(req);
    if (token) revokeSession(db, token);
    return { ok: true };
  });

  route('GET', '/api/auth/me', ({ req }) => ({ account: accountView(db, requireCustomer(db, req, now().getTime())) }));

  route('PATCH', '/api/auth/me', ({ req, body }) => {
    const me = requireCustomer(db, req, now().getTime());
    const phone = clean(body.phone ?? me.phone, 20).replace(/[^\d+]/g, '');
    if (phone && phone.replace(/\D/g, '').length < 8) throw new HttpError(400, 'invalid', 'Số điện thoại không hợp lệ');
    updateProfile(db, me.id, { fullName: clean(body.fullName ?? me.full_name, 80), phone, address: clean(body.address ?? me.address, 200), city: clean(body.city ?? me.city, 80) });
    return { account: accountView(db, customerByEmail(db, me.email)) };
  });

  route('GET', '/api/auth/orders', ({ req }) => {
    const me = requireCustomer(db, req, now().getTime());
    return { orders: ordersOfCustomerId(db, me.id).map((o) => ({ id: o.id, createdAt: o.createdAt, totalVnd: o.pricing.totalVnd, items: o.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty })), payment: { method: o.payment.method, state: o.payment.state }, fulfillment: o.fulfillment, shipping: o.shipping })) };
  });

  route('GET', '/api/products', () => ({ products: listProducts(db).map(publicProduct) }));
  route('GET', '/api/products/:id', ({ params }) => {
    const p = getProduct(db, params.id);
    if (!p || !p.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    return { product: publicProduct(p) };
  });

  route('POST', '/api/quote', async ({ req, body }) => {
    const lines = validLines(body.lines);
    const shipping = SHIPPING_IDS.includes(body.shipping) ? body.shipping : 'standard';
    const q = quote(db, { lines, shipping, promo: clean(body.promo, 24), account: customerFromRequest(db, req, now().getTime()), ref: clean(body.ref, 12).toUpperCase() });
    return { quote: shapeQuote(q) };
  }, { bucket: 'quote', max: 90 });

  /** Tồn kho kiểm theo tổng số lượng của từng sản phẩm (cùng một món có thể nằm ở nhiều dòng, mỗi dòng một biến thể). */
  const stockIssues = (q) => {
    const need = new Map();
    for (const i of q.items) need.set(i.product.id, { product: i.product, qty: (need.get(i.product.id)?.qty ?? 0) + i.qty });
    return [...need.values()].filter(({ product, qty }) => (product.stock ?? 0) < qty).map(({ product, qty }) => ({ id: product.id, name: product.name, wanted: qty, stock: product.stock ?? 0 }));
  };

  /** Rút gọn kết quả báo giá cho giao diện: không gửi nguyên bản ghi sản phẩm (có giá vốn). */
  const shapeQuote = (q) => ({
    items: q.items.map((i) => ({ id: i.id, variant: i.variant ?? '', qty: i.qty, name: i.product.name, priceVnd: i.product.priceVnd, lineVnd: i.lineVnd })),
    count: q.count,
    subtotalVnd: q.subtotalVnd,
    discountVnd: q.discountVnd,
    personalDiscountVnd: q.personalDiscountVnd,
    shippingVnd: q.shippingVnd,
    totalVnd: q.totalVnd,
    promo: q.promoApplied,
    freeShipping: q.freeShipping,
    freeShipRemainingVnd: q.freeShipRemainingVnd,
    personal: q.personal,
    issues: stockIssues(q),
  });

  route('POST', '/api/orders', async ({ req, body }) => {
    const account = customerFromRequest(db, req, now().getTime());
    const customer = validCustomer({ ...body.customer, email: account?.email ?? body.customer?.email });
    // Email đã có tài khoản thì phải đăng nhập mới đặt được: không để người khác gắn đơn vào tài khoản của bạn.
    if (!account && customerByEmail(db, customer.email)?.password_hash) throw new HttpError(401, 'login_required', 'Email này đã có tài khoản. Bạn hãy đăng nhập để đặt hàng.');
    const lines = validLines(body.lines);
    const payment = validPayment(body.payment);
    const id = validOrderId(body.orderId);
    const shipping = SHIPPING_IDS.includes(body.shipping) ? body.shipping : 'standard';
    const ref = clean(body.ref, 12).toUpperCase();

    if (orderExists(db, id)) return { status: 200, body: { order: getOrder(db, id), duplicate: true } };

    // Giá tính lại ở máy chủ từ bảng sản phẩm; khách không quyết định số tiền.
    const q = quote(db, { lines, shipping, promo: clean(body.promo, 24), account, ref });
    if (!q.items.length || q.items.length !== lines.length) throw new HttpError(409, 'unavailable', 'Có sản phẩm không còn bán');
    const [shortage] = stockIssues(q);
    if (shortage) throw new HttpError(409, 'out_of_stock', `${shortage.name} không đủ hàng (còn ${shortage.stock})`);

    const referrer = ref && q.personal.offers.some((o) => o.id === 'referral') ? customerByCode(db, ref) : null;
    const result = transaction(db, () => {
      const saved = upsertCustomer(db, customer, { referredBy: referrer?.id ?? null });
      const option = SHIPPING_ZONES.domestic.options[shipping];
      const createdAt = now().toISOString();
      const items = q.items.map((i) => ({ id: i.id, variant: i.variant ?? '', qty: i.qty, name: i.product.name, priceVnd: i.product.priceVnd, costVnd: i.product.costVnd }));
      const order = {
        id,
        createdAt,
        country: 'VN',
        items: items.map(({ costVnd: _c, ...rest }) => rest),
        pricing: { subtotalVnd: q.subtotalVnd, discountVnd: q.discountVnd, personalDiscountVnd: q.personalDiscountVnd, shippingVnd: q.shippingVnd, totalVnd: q.totalVnd, promo: q.promoApplied, personal: q.personal.offers.map((o) => ({ id: o.id, label: o.label, vnd: o.vnd })) },
        shipping: { id: shipping, label: option.label, days: option.days },
        customer: { fullName: customer.fullName, phone: customer.phone, address: customer.address, city: customer.city, email: customer.email },
        fulfillment: 'packing',
        payment: { method: payment.method, state: payment.state, history: [{ state: payment.state, at: createdAt }] },
      };
      insertOrder(db, { order, customerId: saved.id, items, cardLast4: payment.last4, referralUsed: referrer ? ref : null });
      if (referrer && PAID.has(payment.state)) addReferral(db, referrer.id, saved.id, id);
      return { saved, order };
    });
    const stats = customerStats(db, customer.email);
    const tier = tierFor(stats.spendVnd);
    // Chỉ khách có tài khoản mới có hạng và mã giới thiệu; khách vãng lai được mời tạo tài khoản bằng chính đơn vừa đặt.
    return { status: 201, body: { order: result.order, customer: account ? { loggedIn: true, referralCode: result.saved.referral_code, tier: { id: tier.id, label: tier.label }, next: nextTier(stats.spendVnd), orders: stats.orders, spendVnd: stats.spendVnd } : { loggedIn: false } } };
  }, { bucket: 'order', max: 20 });

  route('GET', '/api/orders/:id', ({ req, params, url }) => {
    const account = customerFromRequest(db, req, now().getTime());
    const email = validEmail(url.searchParams.get('email'));
    const order = getOrder(db, params.id);
    const owner = order && (account ? account.id === order.customerId : email && customerStats(db, email).customer?.id === order.customerId);
    if (!owner) throw new HttpError(404, 'not_found', 'Không tìm thấy đơn khớp với email này');
    const { customerId: _c, sample: _s, ...safe } = order;
    return { order: safe };
  }, { bucket: 'lookup', max: 30 });

  route('POST', '/api/events', ({ body }) => {
    const name = clean(body.name, 20);
    if (!EVENT_NAMES.includes(name)) throw new HttpError(400, 'invalid', 'Tên sự kiện không hợp lệ');
    bumpEvent(db, name, dayKey(now()), Math.min(20, Math.max(1, Number(body.count) || 1)));
    return { ok: true };
  }, { bucket: 'events', max: 240 });

  // prefs: bộ gu đã chọn sẵn (bài trắc nghiệm); text: khách kể bằng lời, được hiểu bằng Gemini (hoặc luật nếu không có AI).
  route('POST', '/api/recommend/taste', async ({ req, body }) => {
    const account = customerFromRequest(db, req, now().getTime());
    const text = clean(body.text, 300);
    const interpreted = text ? await interpretRequest(text, { gemini, ip: req.socket.remoteAddress ?? 'x' }) : null;
    const p = interpreted ? interpreted.prefs : (body.prefs ?? {});
    const axis = (v) => (Number.isFinite(Number(v)) && Number(v) >= 1 && Number(v) <= 5 ? Math.round(Number(v)) : undefined);
    const prefs = { kind: ['ca-phe', 'tra'].includes(p.kind) ? p.kind : undefined, body: axis(p.body), edge: axis(p.edge), sweet: axis(p.sweet), aroma: axis(p.aroma), brew: clean(p.brew, 20) || undefined, maxPriceVnd: Number(p.maxPriceVnd) > 0 ? Number(p.maxPriceVnd) : undefined };
    for (const k of Object.keys(prefs)) if (prefs[k] === undefined) delete prefs[k];
    const result = recommendByTaste(db, { prefs, email: account?.email ?? '', limit: Math.min(6, Math.max(1, Number(body.limit) || 3)) });
    return interpreted ? { ...result, interpreted: { prefs, summary: interpreted.summary, source: interpreted.source } } : result;
  }, { bucket: 'recommend', max: 60 });

  route('GET', '/api/recommend/also-bought/:id', ({ params }) => {
    const result = alsoBought(db, params.id);
    if (!result) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    return result;
  }, { bucket: 'recommend', max: 120 });

  // Trợ lý. Khách đã đăng nhập: lịch sử nằm trong cơ sở dữ liệu theo tài khoản (hạn lưu và số tin tối đa ở server/retention.js).
  // Khách chưa đăng nhập: máy chủ không lưu gì; trình duyệt tự giữ vài lượt gần nhất trong bộ nhớ trang và gửi kèm (`context`) để câu hỏi
  // nối tiếp vẫn hiểu được. Chỉ có số đếm ẩn danh (chat_stats) cho cả hai trường hợp.
  const chatSince = () => cutoffIso(now().getTime(), keep.chatRetentionDays);
  const guestContext = (list) => (Array.isArray(list) ? list.slice(-6).filter((m) => m && (m.role === 'user' || m.role === 'bot') && typeof m.text === 'string').map((m) => ({ role: m.role, text: m.text.slice(0, 400) })) : []);

  route('POST', '/api/chat', async ({ req, body }) => {
    const message = clean(body.message, 400);
    if (!message) throw new HttpError(400, 'invalid', 'Tin nhắn trống');
    const account = customerFromRequest(db, req, now().getTime());
    const history = account ? chatHistory(db, account.id, 8, chatSince()) : guestContext(body.context);
    const { aiError: _aiError, ...answer } = await chatReply(db, { message, account: account ? { ...account, tier: tierFor(customerStats(db, account.email).spendVnd) } : null, history, ip: req.socket.remoteAddress ?? 'x' }, { gemini });
    bumpChatStat(db, { day: dayKey(now()), intent: answer.intent, source: answer.source, member: Boolean(account) });
    if (account) saveChatTurn(db, account.id, { user: message, bot: answer.reply, intent: answer.intent }, { keep: keep.chatKeepPerCustomer, at: now().toISOString() });
    return { ...answer, saved: Boolean(account) };
  }, { bucket: 'chat', max: 40 });

  route('GET', '/api/chat/history', ({ req }) => {
    const account = customerFromRequest(db, req, now().getTime());
    return { messages: account ? chatHistory(db, account.id, 20, chatSince()) : [], saved: Boolean(account), retentionDays: keep.chatRetentionDays };
  }, { bucket: 'chat', max: 40 });

  route('DELETE', '/api/chat/history', ({ req }) => ({ deleted: clearChat(db, requireCustomer(db, req, now().getTime()).id) }), { bucket: 'chat', max: 20 });

  route('POST', '/api/share', ({ body }) => {
    const product = getProduct(db, clean(body.productId, 60));
    if (!product) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    const channel = ['facebook', 'zalo', 'tiktok', 'copy', 'native'].includes(body.channel) ? body.channel : 'copy';
    addShare(db, product.id, channel, clean(body.ref, 12).toUpperCase() || null);
    return { ok: true };
  }, { bucket: 'share', max: 60 });

  route('GET', '/share/:id', ({ params, url, req, res }) => {
    const product = getProduct(db, decodeURIComponent(params.id));
    if (!product || !product.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    const html = sharePage({ product, origin: originOf(req), ref: url.searchParams.get('ref') ?? '' });
    sendText(res, 200, html, 'text/html; charset=utf-8', { 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'none'; frame-ancestors 'none'" });
    return null;
  }, { bucket: 'share-page', max: 120 });

  route('GET', '/api/feeds/products.json', ({ req }) => catalogJson(listProducts(db), originOf(req)));
  route('GET', '/api/feeds/facebook.csv', ({ req, res }) => {
    sendText(res, 200, catalogCsv(listProducts(db), originOf(req)), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="lach-tach-danh-muc.csv"' });
    return null;
  });

  // ── Quản trị ─────────────────────────────────────────────────────
  route('POST', '/api/admin/login', ({ body }) => auth.login(body.password), { bucket: 'login', max: 8 });
  route('POST', '/api/admin/logout', ({ req }) => {
    auth.logout(auth.require(req));
    return { ok: true };
  }, { admin: true });
  route('GET', '/api/admin/data', () => adminData(db), { admin: true });
  route('GET', '/api/admin/analytics', ({ url }) => {
    const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 30));
    return { ...summary(db, { days, today: now() }), chat: chatStats(db, { days, today: now() }) };
  }, { admin: true });
  route('GET', '/api/admin/orders', () => ({ orders: listOrders(db) }), { admin: true });
  route('GET', '/api/admin/customers', () => ({ customers: listCustomers(db) }), { admin: true });
  route('GET', '/api/admin/products', () => ({ products: listProducts(db, { all: true }) }), { admin: true });

  route('PATCH', '/api/admin/orders/:id', ({ params, body }) => {
    const order = getOrder(db, params.id);
    if (!order) throw new HttpError(404, 'not_found', 'Không có đơn này');
    const event = { capture: 'capture', settle: 'settle' }[body.action];
    if (body.action === 'ship') return { order: updateOrderState(db, order.id, { fulfillment: 'shipped' }) };
    if (!event) throw new HttpError(400, 'invalid', 'Thao tác không hợp lệ (capture, ship, settle)');
    if (!canApply(order.payment.state, event)) throw new HttpError(409, 'bad_state', `Không thể ${body.action} khi đơn đang ở trạng thái ${order.payment.state}`);
    const next = applyEvent(order.payment.state, event);
    return { order: updateOrderState(db, order.id, { paymentState: next, fulfillment: event === 'capture' ? 'shipped' : 'delivered' }) };
  }, { admin: true });

  // Chỉ nhận các trường này từ quản trị viên; các trường khác bị bỏ để không ghi dữ liệu tùy ý vào bản ghi sản phẩm.
  const PRODUCT_FIELDS = ['name', 'short', 'spec', 'priceVnd', 'costVnd', 'stock', 'active', 'featured', 'badge', 'art', 'origin', 'blurb', 'description'];
  const pickProduct = (b) => Object.fromEntries(PRODUCT_FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, typeof b[k] === 'string' ? clean(b[k], k === 'description' ? 1500 : 300) : b[k]]));
  const productInput = (input, existing = {}) => {
    const b = pickProduct(input);
    const priceVnd = Number(b.priceVnd ?? existing.priceVnd);
    const costVnd = Number(b.costVnd ?? existing.costVnd);
    const stock = Number(b.stock ?? existing.stock ?? 0);
    if (![priceVnd, costVnd, stock].every((n) => Number.isInteger(n) && n >= 0)) throw new HttpError(400, 'invalid', 'Giá, giá vốn và tồn kho phải là số nguyên không âm');
    const name = clean(b.name ?? existing.name, 120);
    if (!name) throw new HttpError(400, 'invalid', 'Thiếu tên sản phẩm');
    return { ...existing, ...b, id: input.id ?? existing.id, category: input.category ?? existing.category, name, short: clean(b.short ?? existing.short ?? name, 120), spec: clean(b.spec ?? existing.spec ?? '', 120), priceVnd, costVnd, stock, active: b.active === undefined ? (existing.active ?? true) : Boolean(b.active) };
  };
  route('POST', '/api/admin/products', ({ body }) => {
    const id = clean(body.id, 60);
    if (!/^[a-z0-9-]+$/.test(id)) throw new HttpError(400, 'invalid', 'Mã sản phẩm chỉ gồm chữ thường, số và dấu gạch ngang');
    if (getProduct(db, id)) throw new HttpError(409, 'exists', 'Mã sản phẩm đã tồn tại');
    return { status: 201, body: { product: saveProduct(db, productInput({ ...body, id, category: clean(body.category, 20) || 'ca-phe' })) } };
  }, { admin: true });
  route('PUT', '/api/admin/products/:id', ({ params, body }) => {
    const existing = getProduct(db, params.id);
    if (!existing) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    return { product: saveProduct(db, productInput({ ...body, id: existing.id, category: existing.category }, existing)) };
  }, { admin: true });
  route('DELETE', '/api/admin/products/:id', ({ params }) => {
    if (!deleteProduct(db, params.id)) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    return { ok: true };
  }, { admin: true });

  route('POST', '/api/admin/demo', () => seedDemo(db, { today: now() }), { admin: true });
  route('DELETE', '/api/admin/demo', () => clearDemo(db), { admin: true });

  // ── Phục vụ giao diện đã dựng ─────────────────────────────────────
  function serveStatic(req, res, pathname) {
    if (!publicDir) return false;
    const root = resolve(publicDir);
    const rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '') || 'index.html';
    const file = join(root, rel);
    if (file !== root && !file.startsWith(root + sep)) return false;
    const target = existsSync(file) && statSync(file).isDirectory() ? join(file, 'index.html') : file;
    if (!existsSync(target) || !statSync(target).isFile()) return false;
    const type = MIME[extname(target)] ?? 'application/octet-stream';
    const cache = rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, ...SECURITY_HEADERS, 'X-Frame-Options': 'SAMEORIGIN' });
    createReadStream(target).pipe(res);
    return true;
  }

  async function handle(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const ip = req.socket.remoteAddress ?? 'x';
      limit(`${ip}:all`, 600);
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      let matched;
      let params = {};
      for (const r of routes) {
        if (r.method !== method) continue;
        const m = r.regex.exec(url.pathname);
        if (m) {
          matched = r;
          params = m.groups ?? {};
          break;
        }
      }
      if (!matched) {
        if (method === 'GET' && !url.pathname.startsWith('/api/') && serveStatic(req, res, url.pathname)) return;
        if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'not_found', 'Không có đường dẫn này');
        sendText(res, 404, 'Không tìm thấy');
        return;
      }
      if (matched.bucket) limit(`${ip}:${matched.bucket}`, matched.max ?? 60);
      if (matched.admin) auth.require(req);
      const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? await readJson(req) : {};
      const result = await matched.handler({ req, res, url, params, body });
      if (result === null) return; // handler đã tự trả lời
      const status = result?.status && result?.body ? result.status : 200;
      sendJson(res, status, result?.status && result?.body ? result.body : result);
    } catch (error) {
      if (res.headersSent) return;
      if (error instanceof HttpError) sendJson(res, error.status, { error: { code: error.code, message: error.message } });
      else {
        console.error(error);
        sendJson(res, 500, { error: { code: 'internal', message: 'Lỗi máy chủ' } });
      }
    }
  }

  return { handle, db, server: () => createServer(handle) };
}
