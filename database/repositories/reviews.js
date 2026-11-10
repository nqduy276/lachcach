// Kho đánh giá sản phẩm. Quy tắc nghiệp vụ (ai được viết, độ dài) nằm ở backend/services/reviews.js.

import { PAID_LIST } from '../sql.js';

export const ratingAverages = (db) => db.prepare('SELECT product_id AS id, AVG(rating) AS avg, COUNT(*) AS count FROM reviews GROUP BY product_id').all();

export const ratingCounts = (db, productId) => db.prepare('SELECT rating, COUNT(*) AS n FROM reviews WHERE product_id = ? GROUP BY rating').all(productId);

export const reviewsOfProduct = (db, productId, { limit = 20, offset = 0 } = {}) =>
  db
    .prepare(
      'SELECT r.id, r.rating, r.title, r.body, r.sample, r.created_at AS createdAt, c.full_name AS fullName FROM reviews r JOIN customers c ON c.id = r.customer_id WHERE r.product_id = ? ORDER BY r.id DESC LIMIT ? OFFSET ?',
    )
    .all(productId, limit, offset);

/** Khách có đơn đã thanh toán chứa sản phẩm này. */
export const hasPaidOrderWith = (db, customerId, productId) =>
  Boolean(
    db
      .prepare(
        `SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.customer_id = ? AND i.product_id = ? AND o.payment_state IN (${PAID_LIST}) LIMIT 1`,
      )
      .get(customerId, productId),
  );

export const reviewBy = (db, customerId, productId) =>
  db.prepare('SELECT id, rating, title, body, created_at AS createdAt FROM reviews WHERE customer_id = ? AND product_id = ?').get(customerId, productId) ??
  null;

export const upsertReview = (db, { productId, customerId, rating, title, body, at }) =>
  db
    .prepare(
      `INSERT INTO reviews (product_id, customer_id, rating, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_id, customer_id) DO UPDATE SET rating = excluded.rating, title = excluded.title, body = excluded.body, created_at = excluded.created_at`,
    )
    .run(productId, customerId, rating, title, body, at);

export const deleteReviewById = (db, id) => db.prepare('DELETE FROM reviews WHERE id = ?').run(id).changes > 0;

export const allReviews = (db, limit = 200) =>
  db
    .prepare(
      'SELECT r.id, r.product_id AS productId, r.rating, r.title, r.body, r.sample, r.created_at AS createdAt, c.full_name AS fullName, c.email FROM reviews r JOIN customers c ON c.id = r.customer_id ORDER BY r.id DESC LIMIT ?',
    )
    .all(limit);

/** Thêm một đánh giá (dùng cho dữ liệu mẫu); bỏ qua nếu khách đã đánh giá sản phẩm này. */
export const insertReview = (db, { productId, customerId, rating, title, body, at, sample = 0 }) =>
  db
    .prepare('INSERT OR IGNORE INTO reviews (product_id, customer_id, rating, title, body, sample, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(productId, customerId, rating, title, body, sample, at);
