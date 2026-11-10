// Tuyến tài khoản khách: đăng ký, đăng nhập, hồ sơ và đơn của chính mình.
//   POST /api/auth/register|login|email-status|logout, GET|PATCH /api/auth/me, GET /api/auth/orders

import { customerByEmail, ordersOfCustomerId, updateProfile } from '#database/repositories/index.js';

import { accountView, authenticate, bearerToken, createSession, register, requireCustomer, revokeSession } from '../../services/accounts.js';
import { HttpError } from '../core.js';
import { clean, validEmail } from '../validate.js';

export function registerAuthRoutes({ route, db, now, limit }) {
  // ── Tài khoản khách ──────────────────────────────────────────────
  const sessionResponse = (customer) => ({ token: createSession(db, customer.id, now().getTime()), account: accountView(db, customer) });

  route(
    'POST',
    '/api/auth/register',
    async ({ body }) => {
      const email = validEmail(body.email);
      if (!email) throw new HttpError(400, 'invalid', 'Email không hợp lệ');
      const customer = await register(db, {
        email,
        password: String(body.password ?? ''),
        fullName: clean(body.fullName, 80),
        claimOrderId: clean(body.claimOrderId, 40).toUpperCase(),
      });
      return { status: 201, body: sessionResponse(customer) };
    },
    { bucket: 'auth-register', max: 15 },
  );

  route(
    'POST',
    '/api/auth/login',
    async ({ body }) => {
      const email = validEmail(body.email);
      if (!email) throw new HttpError(401, 'bad_credentials', 'Email hoặc mật khẩu không đúng');
      limit(`login-email:${email}`, 10, 15 * 60_000); // thử sai quá nhiều lần với cùng một email thì tạm khóa
      return sessionResponse(await authenticate(db, { email, password: body.password }));
    },
    { bucket: 'auth-login', max: 20 },
  );

  // Dùng ở bước thanh toán: email này đã có tài khoản chưa (để mời đăng nhập thay vì thanh toán rồi mới bị từ chối).
  route(
    'POST',
    '/api/auth/email-status',
    ({ body }) => {
      const email = validEmail(body.email);
      if (!email) throw new HttpError(400, 'invalid', 'Email không hợp lệ');
      return { hasAccount: Boolean(customerByEmail(db, email)?.password_hash) };
    },
    { bucket: 'auth-check', max: 20 },
  );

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
    updateProfile(db, me.id, {
      fullName: clean(body.fullName ?? me.full_name, 80),
      phone,
      address: clean(body.address ?? me.address, 200),
      city: clean(body.city ?? me.city, 80),
    });
    return { account: accountView(db, customerByEmail(db, me.email)) };
  });

  route('GET', '/api/auth/orders', ({ req }) => {
    const me = requireCustomer(db, req, now().getTime());
    return {
      orders: ordersOfCustomerId(db, me.id).map((o) => ({
        id: o.id,
        createdAt: o.createdAt,
        totalVnd: o.pricing.totalVnd,
        items: o.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty })),
        payment: { method: o.payment.method, state: o.payment.state },
        fulfillment: o.fulfillment,
        shipping: o.shipping,
        shipment: o.shipment,
        cancel: o.cancel,
      })),
    };
  });
}
