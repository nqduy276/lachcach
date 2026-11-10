// Tuyến danh mục: sản phẩm, đếm hành vi ẩn danh, gợi ý theo gu và món hay mua kèm.
//   GET /api/products, GET /api/products/:id, POST /api/events, POST /api/recommend/taste, GET /api/recommend/also-bought/:id

import { bumpEvent, getProduct, listProducts, popularity } from '#database/repositories/index.js';
import { dayKey, EVENT_NAMES } from '#shared/commerce/events.js';

import { customerFromRequest } from '../../services/accounts.js';
import { alsoBought, interpretRequest, recommendByTaste } from '../../services/recommend.js';
import { ratingSummary } from '../../services/reviews.js';
import { HttpError } from '../core.js';
import { clean } from '../validate.js';

export function registerCatalogRoutes({ route, db, now, gemini }) {
  /** Sản phẩm gửi cho khách: bỏ giá vốn; thêm điểm đánh giá và số đã bán (chỉ khi đã có). */
  const publicProduct = (p, extra = { ratings: ratingSummary(db), sold: popularity(db) }) => {
    const { costVnd: _cost, ...rest } = p;
    return { ...rest, ...(extra.ratings[p.id] ? { rating: extra.ratings[p.id] } : {}), ...(extra.sold[p.id] ? { sold: extra.sold[p.id] } : {}) };
  };

  route('GET', '/api/products', () => {
    const extra = { ratings: ratingSummary(db), sold: popularity(db) };
    return { products: listProducts(db).map((p) => publicProduct(p, extra)) };
  });
  route('GET', '/api/products/:id', ({ params }) => {
    const p = getProduct(db, params.id);
    if (!p || !p.active) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
    return { product: publicProduct(p) };
  });

  route(
    'POST',
    '/api/events',
    ({ body }) => {
      const name = clean(body.name, 20);
      if (!EVENT_NAMES.includes(name)) throw new HttpError(400, 'invalid', 'Tên sự kiện không hợp lệ');
      bumpEvent(db, name, dayKey(now()), Math.min(20, Math.max(1, Number(body.count) || 1)));
      return { ok: true };
    },
    { bucket: 'events', max: 240 },
  );

  // prefs: bộ gu đã chọn sẵn (bài trắc nghiệm); text: khách kể bằng lời, được hiểu bằng Gemini (hoặc luật nếu không có AI).
  route(
    'POST',
    '/api/recommend/taste',
    async ({ req, body }) => {
      const account = customerFromRequest(db, req, now().getTime());
      const text = clean(body.text, 300);
      const interpreted = text ? await interpretRequest(text, { gemini, ip: req.socket.remoteAddress ?? 'x' }) : null;
      const p = interpreted ? interpreted.prefs : (body.prefs ?? {});
      const axis = (v) => (Number.isFinite(Number(v)) && Number(v) >= 1 && Number(v) <= 5 ? Math.round(Number(v)) : undefined);
      const prefs = {
        kind: ['ca-phe', 'tra'].includes(p.kind) ? p.kind : undefined,
        body: axis(p.body),
        edge: axis(p.edge),
        sweet: axis(p.sweet),
        aroma: axis(p.aroma),
        brew: clean(p.brew, 20) || undefined,
        maxPriceVnd: Number(p.maxPriceVnd) > 0 ? Number(p.maxPriceVnd) : undefined,
      };
      for (const k of Object.keys(prefs)) if (prefs[k] === undefined) delete prefs[k];
      const result = recommendByTaste(db, { prefs, email: account?.email ?? '', limit: Math.min(6, Math.max(1, Number(body.limit) || 3)) });
      return interpreted ? { ...result, interpreted: { prefs, summary: interpreted.summary, source: interpreted.source } } : result;
    },
    { bucket: 'recommend', max: 60 },
  );

  route(
    'GET',
    '/api/recommend/also-bought/:id',
    ({ params }) => {
      const result = alsoBought(db, params.id);
      if (!result) throw new HttpError(404, 'not_found', 'Không có sản phẩm này');
      return result;
    },
    { bucket: 'recommend', max: 120 },
  );
}
