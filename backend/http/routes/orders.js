// Tuyến đặt hàng: báo giá có ưu đãi, tạo đơn (máy chủ tự tính lại tiền), tra đơn và khách tự hủy đơn.
//   POST /api/quote, POST /api/orders, GET /api/orders/:id, POST /api/orders/:id/cancel

import { transaction } from '#database/connection.js';
import {
  addReferral,
  customerByCode,
  customerByEmail,
  customerStats,
  getOrder,
  insertOrder,
  orderExists,
  upsertCustomer,
} from '#database/repositories/index.js';
import { PAID_STATES } from '#shared/commerce/analytics.js';
import { SHIPPING_ZONES } from '#shared/commerce/pricing.js';

import { customerFromRequest } from '../../services/accounts.js';
import { cancelOrder, isLiveMethod, publicOrder } from '../../services/orders.js';
import { nextTier, quote, tierFor } from '../../services/pricing.js';
import { identityComplete, livePaymentMethods, readSettings } from '../../services/settings.js';
import { HttpError } from '../core.js';
import { clean, SHIPPING_IDS, validCustomer, validEmail, validLines, validOrderId, validPayment } from '../validate.js';

export function registerOrderRoutes({ route, db, now, config, persistent, notify }) {
  route(
    'POST',
    '/api/quote',
    async ({ req, body }) => {
      const lines = validLines(body.lines);
      const shipping = SHIPPING_IDS.includes(body.shipping) ? body.shipping : 'standard';
      const q = quote(db, {
        lines,
        shipping,
        promo: clean(body.promo, 24),
        account: customerFromRequest(db, req, now().getTime()),
        ref: clean(body.ref, 12).toUpperCase(),
        paymentFeeVnd: paymentFee(body.method),
      });
      return { quote: shapeQuote(q) };
    },
    { bucket: 'quote', max: 90 },
  );

  /** Phí thu hộ (COD) cộng vào đơn; chỉ có ở chế độ bán thật và khi chọn thanh toán khi nhận hàng. */
  const paymentFee = (method) => (config.live && method === 'cod' ? readSettings(db).codFeeVnd : 0);

  /** Tồn kho kiểm theo tổng số lượng của từng sản phẩm (cùng một món có thể nằm ở nhiều dòng, mỗi dòng một biến thể). */
  const stockIssues = (q) => {
    const need = new Map();
    for (const i of q.items) need.set(i.product.id, { product: i.product, qty: (need.get(i.product.id)?.qty ?? 0) + i.qty });
    return [...need.values()]
      .filter(({ product, qty }) => (product.stock ?? 0) < qty)
      .map(({ product, qty }) => ({ id: product.id, name: product.name, wanted: qty, stock: product.stock ?? 0 }));
  };

  /** Rút gọn kết quả báo giá cho giao diện: không gửi nguyên bản ghi sản phẩm (có giá vốn). */
  const shapeQuote = (q) => ({
    items: q.items.map((i) => ({ id: i.id, variant: i.variant ?? '', qty: i.qty, name: i.product.name, priceVnd: i.product.priceVnd, lineVnd: i.lineVnd })),
    count: q.count,
    subtotalVnd: q.subtotalVnd,
    discountVnd: q.discountVnd,
    personalDiscountVnd: q.personalDiscountVnd,
    shippingVnd: q.shippingVnd,
    paymentFeeVnd: q.paymentFeeVnd,
    totalVnd: q.totalVnd,
    promo: q.promoApplied,
    freeShipping: q.freeShipping,
    freeShipRemainingVnd: q.freeShipRemainingVnd,
    personal: q.personal,
    issues: stockIssues(q),
  });

  route(
    'POST',
    '/api/orders',
    async ({ req, body }) => {
      const account = customerFromRequest(db, req, now().getTime());
      const customer = validCustomer({ ...body.customer, email: account?.email ?? body.customer?.email });
      // Email đã có tài khoản thì phải đăng nhập mới đặt được: không để người khác gắn đơn vào tài khoản của bạn.
      if (!account && customerByEmail(db, customer.email)?.password_hash)
        throw new HttpError(401, 'login_required', 'Email này đã có tài khoản. Bạn hãy đăng nhập để đặt hàng.');
      const lines = validLines(body.lines);
      const payment = validPayment(body.payment, { live: config.live });
      const id = validOrderId(body.orderId);
      const settings = readSettings(db);
      if (config.live) {
        if (!persistent)
          throw new HttpError(
            503,
            'not_persistent',
            'Máy chủ chưa có nơi lưu dữ liệu bền nên chưa nhận đơn. Chủ cửa hàng cần chạy máy chủ có ổ đĩa (xem tai-lieu/VAN-HANH.md).',
          );
        if (!identityComplete(settings))
          throw new HttpError(503, 'not_ready', 'Cửa hàng chưa hoàn tất thông tin nên chưa nhận đơn. Bạn vui lòng quay lại sau hoặc liên hệ cửa hàng.');
        if (!livePaymentMethods(settings).some((m) => m.id === payment.method))
          throw new HttpError(409, 'method_unavailable', 'Cách thanh toán này hiện không dùng được');
      }
      const shipping = SHIPPING_IDS.includes(body.shipping) ? body.shipping : 'standard';
      const ref = clean(body.ref, 12).toUpperCase();

      if (orderExists(db, id)) {
        // Đặt lại cùng mã (mạng chập chờn): chỉ chủ đơn mới nhận lại nội dung đơn.
        const existing = getOrder(db, id);
        const owner = existing.customerId === (account?.id ?? customerStats(db, customer.email).customer?.id);
        return { status: 200, body: { order: owner ? publicOrder(existing) : { id }, duplicate: true } };
      }

      // Giá tính lại ở máy chủ từ bảng sản phẩm; khách không quyết định số tiền.
      const q = quote(db, { lines, shipping, promo: clean(body.promo, 24), account, ref, paymentFeeVnd: paymentFee(payment.method) });
      if (!q.items.length || q.items.length !== lines.length) throw new HttpError(409, 'unavailable', 'Có sản phẩm không còn bán');
      const [shortage] = stockIssues(q);
      if (shortage) throw new HttpError(409, 'out_of_stock', `${shortage.name} không đủ hàng (còn ${shortage.stock})`);

      const referrer = ref && q.personal.offers.some((o) => o.id === 'referral') ? customerByCode(db, ref) : null;
      const result = transaction(db, () => {
        const saved = upsertCustomer(db, customer, { referredBy: referrer?.id ?? null });
        const option = SHIPPING_ZONES.domestic.options[shipping];
        const createdAt = now().toISOString();
        const items = q.items.map((i) => ({
          id: i.id,
          variant: i.variant ?? '',
          qty: i.qty,
          name: i.product.name,
          priceVnd: i.product.priceVnd,
          costVnd: i.product.costVnd,
        }));
        const order = {
          id,
          createdAt,
          country: 'VN',
          items: items.map(({ costVnd: _c, ...rest }) => rest),
          pricing: {
            subtotalVnd: q.subtotalVnd,
            discountVnd: q.discountVnd,
            personalDiscountVnd: q.personalDiscountVnd,
            shippingVnd: q.shippingVnd,
            paymentFeeVnd: q.paymentFeeVnd,
            totalVnd: q.totalVnd,
            promo: q.promoApplied,
            personal: q.personal.offers.map((o) => ({ id: o.id, label: o.label, vnd: o.vnd })),
          },
          shipping: { id: shipping, label: option.label, days: option.days },
          customer: { fullName: customer.fullName, phone: customer.phone, address: customer.address, city: customer.city, email: customer.email },
          fulfillment: 'packing',
          payment: { method: payment.method, state: payment.state, history: [{ state: payment.state, at: createdAt }] },
        };
        insertOrder(db, { order, customerId: saved.id, items, cardLast4: payment.last4, referralUsed: referrer ? ref : null });
        if (referrer && PAID_STATES.has(payment.state)) addReferral(db, referrer.id, saved.id, id);
        return { saved, order };
      });
      const stats = customerStats(db, customer.email);
      const tier = tierFor(stats.spendVnd);
      notify(
        'order.created',
        `Đơn mới ${id}: ${result.order.items.map((i) => `${i.qty} x ${i.name}`).join(', ')}. Tổng ${result.order.pricing.totalVnd.toLocaleString('vi-VN')} ₫, ${payment.method === 'cod' ? 'thanh toán khi nhận hàng' : payment.method === 'bank' ? 'chờ chuyển khoản' : payment.method}. Giao tới ${customer.fullName}, ${customer.city}.`,
        { orderId: id, totalVnd: result.order.pricing.totalVnd, method: payment.method },
      );
      // Chỉ khách có tài khoản mới có hạng và mã giới thiệu; khách vãng lai được mời tạo tài khoản bằng chính đơn vừa đặt.
      return {
        status: 201,
        body: {
          order: result.order,
          customer: account
            ? {
                loggedIn: true,
                referralCode: result.saved.referral_code,
                tier: { id: tier.id, label: tier.label },
                next: nextTier(stats.spendVnd),
                orders: stats.orders,
                spendVnd: stats.spendVnd,
              }
            : { loggedIn: false },
        },
      };
    },
    { bucket: 'order', max: 20 },
  );

  route(
    'GET',
    '/api/orders/:id',
    ({ req, params, url }) => {
      const account = customerFromRequest(db, req, now().getTime());
      const email = validEmail(url.searchParams.get('email'));
      const order = getOrder(db, params.id);
      const owner = order && (account ? account.id === order.customerId : email && customerStats(db, email).customer?.id === order.customerId);
      if (!owner) throw new HttpError(404, 'not_found', 'Không tìm thấy đơn khớp với email này');
      return { order: publicOrder(order) };
    },
    { bucket: 'lookup', max: 30 },
  );

  // Khách tự hủy đơn khi chưa giao (chỉ đơn bán thật); chủ đơn là tài khoản đang đăng nhập hoặc người biết email của đơn.
  route(
    'POST',
    '/api/orders/:id/cancel',
    ({ req, params, body }) => {
      const account = customerFromRequest(db, req, now().getTime());
      const email = validEmail(body.email);
      const order = getOrder(db, params.id);
      const owner = order && (account ? account.id === order.customerId : email && customerStats(db, email).customer?.id === order.customerId);
      if (!owner) throw new HttpError(404, 'not_found', 'Không tìm thấy đơn khớp với email này');
      if (!isLiveMethod(order.payment.method)) throw new HttpError(409, 'bad_state', 'Đơn này không hủy được');
      const cancelled = cancelOrder(db, order.id, { reason: clean(body.reason, 200) || 'Khách hủy đơn', by: 'khách', now: now() });
      notify('order.cancelled', `Khách hủy đơn ${order.id}.`, { orderId: order.id });
      return { order: publicOrder(cancelled) };
    },
    { bucket: 'lookup', max: 10 },
  );
}
