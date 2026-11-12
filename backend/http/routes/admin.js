// Tuyến quản trị cốt lõi: đăng nhập, số liệu, đơn hàng, khách hàng, sản phẩm và dữ liệu mẫu. Mọi tuyến (trừ đăng nhập) cần `admin: true`.
//   POST /api/admin/login|logout, GET /api/admin/{data,analytics,orders,customers,products}, PATCH /api/admin/orders/:id,
//   POST|PUT|DELETE /api/admin/products, POST|DELETE /api/admin/demo

import { chatStats, deleteProduct, getProduct, listCustomers, listOrders, listProducts, saveProduct } from '#database/repositories/index.js';
import { clearDemo, seedDemo } from '#database/seeds/demo.js';

import { adminData, summary } from '../../services/analytics.js';
import { audit } from '../../services/audit.js';
import { adminOrderAction } from '../../services/orders.js';
import { HttpError } from '../core.js';
import { productInput } from '../product-input.js';
import { clean } from '../validate.js';

export function registerAdminRoutes({ route, db, now, auth, config }) {
  // Quản trị
  route('POST', '/api/admin/login', ({ body }) => auth.login(body.password), { bucket: 'login', max: 8 });
  route(
    'POST',
    '/api/admin/logout',
    ({ req }) => {
      auth.logout(auth.require(req));
      return { ok: true };
    },
    { admin: true },
  );
  route('GET', '/api/admin/data', () => adminData(db), { admin: true });
  route(
    'GET',
    '/api/admin/analytics',
    ({ url }) => {
      const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 30));
      return { ...summary(db, { days, today: now() }), chat: chatStats(db, { days, today: now() }) };
    },
    { admin: true },
  );
  route('GET', '/api/admin/orders', () => ({ orders: listOrders(db) }), { admin: true });
  route('GET', '/api/admin/customers', () => ({ customers: listCustomers(db) }), { admin: true });
  route('GET', '/api/admin/products', () => ({ products: listProducts(db, { all: true }) }), { admin: true });

  route(
    'PATCH',
    '/api/admin/orders/:id',
    ({ params, body }) => {
      const order = adminOrderAction(db, params.id, body, { now: now() });
      audit(db, `order.${body.action}`, params.id, [body.carrier, body.tracking, body.reason].filter(Boolean).join(' · '));
      return { order };
    },
    { admin: true },
  );

  route(
    'POST',
    '/api/admin/products',
    ({ body }) => {
      const id = clean(body.id, 60);
      if (!/^[a-z0-9-]+$/.test(id)) throw new HttpError(400, 'invalid', 'Mã sản phẩm chỉ gồm chữ thường, số và dấu gạch ngang');
      if (getProduct(db, id)) throw new HttpError(409, 'exists', 'Mã sản phẩm đã tồn tại');
      return { status: 201, body: { product: saveProduct(db, productInput({ ...body, id, category: clean(body.category, 20) || 'ca-phe' })) } };
    },
    { admin: true },
  );
  route(
    'PUT',
    '/api/admin/products/:id',
    ({ params, body }) => {
      const existing = getProduct(db, params.id);
      if (!existing) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      return { product: saveProduct(db, productInput({ ...body, id: existing.id, category: existing.category }, existing)) };
    },
    { admin: true },
  );
  route(
    'DELETE',
    '/api/admin/products/:id',
    ({ params }) => {
      if (!deleteProduct(db, params.id)) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      return { ok: true };
    },
    { admin: true },
  );

  route(
    'POST',
    '/api/admin/demo',
    () => {
      if (config.live) throw new HttpError(409, 'live_mode', 'Cửa hàng đang bán thật, không nạp dữ liệu mẫu');
      return seedDemo(db, { today: now() });
    },
    { admin: true },
  );
  route('DELETE', '/api/admin/demo', () => clearDemo(db), { admin: true });
}
