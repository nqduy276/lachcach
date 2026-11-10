// Kho số đếm ẩn danh: hành vi theo ngày và lượt chia sẻ.

import { nowIso } from '../sql.js';

export function bumpEvent(db, name, day, count = 1, sample = 0) {
  db.prepare(
    'INSERT INTO events (day, name, sample, count) VALUES (?, ?, ?, ?) ON CONFLICT(day, name, sample) DO UPDATE SET count = count + excluded.count',
  ).run(day, name, sample, count);
}
/** Số đếm theo ngày: { '2026-10-06': { view: 120, cart: 9, ... } }. Gộp số thật và số mẫu. */
export function eventDays(db) {
  const days = {};
  for (const r of db.prepare('SELECT day, name, SUM(count) AS count FROM events GROUP BY day, name').all()) (days[r.day] ??= {})[r.name] = r.count;
  return days;
}

export const addShare = (db, productId, channel, refCode) =>
  db.prepare('INSERT INTO shares (product_id, channel, ref_code, created_at) VALUES (?, ?, ?, ?)').run(productId, channel, refCode ?? null, nowIso());
export const shareStats = (db) => db.prepare('SELECT channel, COUNT(*) AS n FROM shares GROUP BY channel ORDER BY n DESC').all();
