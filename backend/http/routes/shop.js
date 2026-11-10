// Các tuyến công khai của cửa hàng thật: đánh giá sản phẩm, liên hệ, ảnh tải lên, sơ đồ trang cho công cụ tìm kiếm.

import { getProduct, insertContactMessage, listProducts } from '#database/repositories/index.js';

import { customerFromRequest, requireCustomer } from '../../services/accounts.js';
import { hasPurchased, myReview, productReviews, saveReview } from '../../services/reviews.js';
import { productPage, robotsTxt, sitemapXml } from '../../services/seo.js';
import { readSettings } from '../../services/settings.js';
import { getUpload } from '../../services/uploads.js';
import { HttpError, sendText } from '../core.js';
import { clean, validEmail } from '../validate.js';

export function registerShopRoutes({ route, db, now, notify, originOf }) {
  route(
    'GET',
    '/api/products/:id/reviews',
    ({ req, params }) => {
      const product = getProduct(db, params.id);
      if (!product || !product.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      const me = customerFromRequest(db, req, now().getTime());
      return {
        ...productReviews(db, product.id),
        canReview: Boolean(me && hasPurchased(db, me.id, product.id)),
        loggedIn: Boolean(me),
        mine: me ? myReview(db, me.id, product.id) : null,
      };
    },
    { bucket: 'reviews', max: 120 },
  );

  route(
    'POST',
    '/api/products/:id/reviews',
    ({ req, params, body }) => {
      const me = requireCustomer(db, req, now().getTime());
      const product = getProduct(db, params.id);
      if (!product || !product.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      const mine = saveReview(db, { productId: product.id, customerId: me.id, rating: body.rating, title: body.title, body: body.body });
      return { status: 201, body: { review: mine, ...productReviews(db, product.id) } };
    },
    { bucket: 'review-write', max: 10 },
  );

  route(
    'POST',
    '/api/contact',
    ({ body }) => {
      if (clean(body.website, 100)) return { ok: true }; // ô bẫy dành cho máy: người thật không thấy nên không điền
      const name = clean(body.name, 80);
      const email = validEmail(body.email);
      const message = clean(body.message, 1500);
      if (!name) throw new HttpError(400, 'invalid', 'Nhập họ tên');
      if (!email) throw new HttpError(400, 'invalid', 'Email không hợp lệ');
      if (message.length < 10) throw new HttpError(400, 'invalid', 'Nội dung cần ít nhất 10 ký tự');
      const phone = clean(body.phone, 20).replace(/[^\d+ ]/g, '');
      insertContactMessage(db, { name, email, phone, message, createdAt: now().toISOString() });
      notify('contact.new', `Tin nhắn liên hệ từ ${name} (${email}${phone ? `, ${phone}` : ''}): ${message.slice(0, 300)}`, { name, email, phone });
      return { status: 201, body: { ok: true } };
    },
    { bucket: 'contact', max: 5 },
  );

  route(
    'GET',
    '/uploads/:id',
    ({ params, res }) => {
      const file = getUpload(db, params.id);
      if (!file) throw new HttpError(404, 'not_found', 'Không có ảnh này');
      res.writeHead(200, {
        'Content-Type': file.mime,
        'Content-Length': file.data.length,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
      res.end(file.data);
      return null;
    },
    { bucket: 'static', max: 600 },
  );

  // Trang sản phẩm cho công cụ tìm kiếm và mạng xã hội: HTML đầy đủ chữ và dữ liệu có cấu trúc; người thật được chuyển vào cửa hàng.
  route(
    'GET',
    '/san-pham/:id',
    ({ params, url, req, res }) => {
      const product = getProduct(db, decodeURIComponent(params.id));
      if (!product || !product.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      const { summary } = productReviews(db, product.id, { limit: 0 });
      sendText(
        res,
        200,
        productPage({ product, origin: originOf(req), ref: url.searchParams.get('ref') ?? '', settings: readSettings(db), rating: summary }),
        'text/html; charset=utf-8',
        {
          'Cache-Control': 'public, max-age=300',
          'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'",
        },
      );
      return null;
    },
    { bucket: 'share-page', max: 120 },
  );

  route('GET', '/sitemap.xml', ({ req, res }) => {
    sendText(res, 200, sitemapXml({ products: listProducts(db), origin: originOf(req) }), 'application/xml; charset=utf-8', {
      'Cache-Control': 'public, max-age=3600',
    });
    return null;
  });

  route('GET', '/robots.txt', ({ req, res }) => {
    sendText(res, 200, robotsTxt({ origin: originOf(req) }), 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
    return null;
  });
}
