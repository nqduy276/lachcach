// Tuyến bán hàng qua mạng xã hội: ghi lượt chia sẻ, trang xem trước cho Facebook/Zalo và danh mục sản phẩm cho Facebook Shop, TikTok Shop.
//   POST /api/share, GET /share/:id, GET /api/feeds/products.json|facebook.csv

import { addShare, getProduct, listProducts } from '#database/repositories/index.js';

import { catalogCsv, catalogJson, sharePage } from '../../services/social.js';
import { HttpError, sendText } from '../core.js';
import { clean } from '../validate.js';

export function registerSocialRoutes({ route, db, originOf }) {
  route(
    'POST',
    '/api/share',
    ({ body }) => {
      const product = getProduct(db, clean(body.productId, 60));
      if (!product) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      const channel = ['facebook', 'zalo', 'tiktok', 'copy', 'native'].includes(body.channel) ? body.channel : 'copy';
      addShare(db, product.id, channel, clean(body.ref, 12).toUpperCase() || null);
      return { ok: true };
    },
    { bucket: 'share', max: 60 },
  );

  route(
    'GET',
    '/share/:id',
    ({ params, url, req, res }) => {
      const product = getProduct(db, decodeURIComponent(params.id));
      if (!product || !product.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      const html = sharePage({ product, origin: originOf(req), ref: url.searchParams.get('ref') ?? '' });
      sendText(res, 200, html, 'text/html; charset=utf-8', {
        'Cache-Control': 'public, max-age=300',
        'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'none'; frame-ancestors 'none'",
      });
      return null;
    },
    { bucket: 'share-page', max: 120 },
  );

  route('GET', '/api/feeds/products.json', ({ req }) => catalogJson(listProducts(db), originOf(req)));
  route('GET', '/api/feeds/facebook.csv', ({ req, res }) => {
    sendText(res, 200, catalogCsv(listProducts(db), originOf(req)), 'text/csv; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="lach-tach-danh-muc.csv"',
    });
    return null;
  });
}
