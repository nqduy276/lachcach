// Đánh giá sản phẩm của khách. Quy tắc: mỗi khách một đánh giá cho mỗi sản phẩm (viết lại thì thay thế bản cũ), và chỉ khách đã nhận
// hàng hoặc đã thanh toán đơn có sản phẩm đó mới viết được, nên đánh giá luôn từ người mua thật. Tên hiển thị rút gọn để giữ riêng tư.

import {
  allReviews,
  deleteReviewById,
  hasPaidOrderWith,
  ratingAverages,
  ratingCounts,
  reviewBy,
  reviewsOfProduct,
  upsertReview,
} from '#database/repositories/index.js';

import { HttpError } from '../http/core.js';
import { clean } from '../http/validate.js';

/** "Nguyễn Quốc Duy" → "Duy N.": tên gọi và chữ cái đầu của họ. */
export function displayName(fullName) {
  const words = String(fullName ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'Khách hàng';
  if (words.length === 1) return words[0];
  return `${words.at(-1)} ${words[0][0].toUpperCase()}.`;
}

/** Điểm trung bình và số đánh giá của mọi sản phẩm: { [id]: { avg, count } }. */
export function ratingSummary(db) {
  const out = {};
  for (const r of ratingAverages(db)) out[r.id] = { avg: Math.round(r.avg * 10) / 10, count: r.count };
  return out;
}

export function productReviews(db, productId, { limit = 20, offset = 0 } = {}) {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of ratingCounts(db, productId)) dist[r.rating] = r.n;
  const count = Object.values(dist).reduce((a, b) => a + b, 0);
  const avg = count ? Math.round((Object.entries(dist).reduce((a, [k, n]) => a + Number(k) * n, 0) / count) * 10) / 10 : 0;
  const reviews = reviewsOfProduct(db, productId, { limit, offset }).map(({ fullName, sample, ...r }) => ({
    ...r,
    author: displayName(fullName),
    sample: Boolean(sample),
  }));
  return { summary: { avg, count, distribution: dist }, reviews };
}

/** Khách đã có đơn thanh toán xong (hoặc đã giao, với COD) chứa sản phẩm này. */
export const hasPurchased = (db, customerId, productId) => hasPaidOrderWith(db, customerId, productId);

export const myReview = (db, customerId, productId) => reviewBy(db, customerId, productId);

export function saveReview(db, { productId, customerId, rating, title, body }) {
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new HttpError(400, 'invalid', 'Chọn số sao từ 1 đến 5');
  const text = clean(body, 1000);
  if (text.length < 10) throw new HttpError(400, 'invalid', 'Hãy viết ít nhất 10 ký tự về sản phẩm');
  if (!hasPurchased(db, customerId, productId)) throw new HttpError(403, 'not_purchased', 'Chỉ khách đã mua và nhận sản phẩm này mới đánh giá được');
  upsertReview(db, { productId, customerId, rating: stars, title: clean(title, 80), body: text, at: new Date().toISOString() });
  return myReview(db, customerId, productId);
}

export const deleteReview = (db, id) => deleteReviewById(db, id);

export const listAllReviews = (db, limit = 200) => allReviews(db, limit).map((r) => ({ ...r, sample: Boolean(r.sample) }));
