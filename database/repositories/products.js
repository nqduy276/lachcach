// Kho sản phẩm: danh mục bán hàng. Các cột lõi (giá, giá vốn, tồn kho, hiển thị) nằm ở cột riêng để truy vấn; phần còn lại trong cột JSON `data`.

import { transaction } from '../connection.js';

const rowToProduct = (row) => ({
  ...JSON.parse(row.data),
  id: row.id,
  name: row.name,
  category: row.category,
  priceVnd: row.price_vnd,
  costVnd: row.cost_vnd,
  stock: row.stock,
  active: Boolean(row.active),
});

/**
 * Nạp danh mục gốc vào bảng sản phẩm. Món đã có (do quản trị sửa) được giữ nguyên, chỉ bổ sung những trường mới của danh mục gốc
 * mà bản đã lưu còn thiếu (mã SKU, ảnh), để cơ sở dữ liệu cũ nhận được ảnh mà không mất chỉnh sửa của quản trị.
 * Ảnh đóng gói sẵn (products/...) mà danh mục không còn dùng thì được thay bằng bộ ảnh hiện tại; ảnh quản trị tải lên luôn được giữ.
 */
export function seedProducts(db, products) {
  const insert = db.prepare('INSERT OR IGNORE INTO products (id, name, category, price_vnd, cost_vnd, stock, active, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const find = db.prepare('SELECT data FROM products WHERE id = ?');
  const patch = db.prepare('UPDATE products SET data = ? WHERE id = ?');
  transaction(db, () => {
    for (const p of products) {
      const inserted = Number(insert.run(p.id, p.name, p.category, p.priceVnd, p.costVnd, p.stock ?? 0, p.active === false ? 0 : 1, JSON.stringify(p)).changes);
      if (inserted) continue;
      const data = JSON.parse(find.get(p.id).data);
      const missing = Object.fromEntries(['sku', 'photos'].filter((k) => p[k] !== undefined && data[k] === undefined).map((k) => [k, p[k]]));
      const own = (data.photos ?? []).filter((ph) => !ph.src.startsWith('products/'));
      const outdated = (data.photos ?? []).some((ph) => ph.src.startsWith('products/') && !p.photos?.some((q) => q.src === ph.src));
      if (outdated) missing.photos = [...own, ...(p.photos ?? [])];
      if (Object.keys(missing).length) patch.run(JSON.stringify({ ...data, ...missing }), p.id);
    }
  });
}

export const listProducts = (db, { all = false } = {}) =>
  db
    .prepare(`SELECT * FROM products ${all ? '' : 'WHERE active = 1'} ORDER BY rowid`)
    .all()
    .map(rowToProduct);
export const getProduct = (db, id) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  return row ? rowToProduct(row) : null;
};

/** Cập nhật một sản phẩm: các cột lõi nằm ở cột riêng, phần còn lại trong JSON. */
export function saveProduct(db, product) {
  const { id, name, category, priceVnd, costVnd, stock = 0, active = true, ...rest } = product;
  const data = JSON.stringify({ ...rest, id, name, category, priceVnd, costVnd, stock, active });
  db.prepare(
    `INSERT INTO products (id, name, category, price_vnd, cost_vnd, stock, active, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, price_vnd = excluded.price_vnd, cost_vnd = excluded.cost_vnd, stock = excluded.stock, active = excluded.active, data = excluded.data`,
  ).run(id, name, category, priceVnd, costVnd, stock, active ? 1 : 0, data);
  return getProduct(db, id);
}

export const deleteProduct = (db, id) => db.prepare('DELETE FROM products WHERE id = ?').run(id).changes > 0;
