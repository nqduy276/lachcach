// Cơ sở dữ liệu SQLite của Lách Tách, dùng mô-đun có sẵn `node:sqlite` của Node (không cần thư viện ngoài).
// Lưu: khách hàng (kèm mật khẩu băm và phiên đăng nhập), đơn hàng và dòng hàng, sản phẩm (để tính giá, tồn kho, gợi ý),
// số đếm hành vi, tin nhắn trợ lý, lượt chia sẻ và lượt giới thiệu. Số thẻ KHÔNG BAO GIỜ được lưu: chỉ có phương thức, trạng thái và bốn số cuối.

import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS customers (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  full_name     TEXT NOT NULL DEFAULT '',
  phone         TEXT NOT NULL DEFAULT '',
  address       TEXT NOT NULL DEFAULT '',
  city          TEXT NOT NULL DEFAULT '',
  referral_code TEXT NOT NULL UNIQUE,
  referred_by   INTEGER REFERENCES customers(id),
  sample        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  password_hash TEXT
);

-- Phiên đăng nhập của khách: chỉ lưu bản băm SHA-256 của mã, nên đọc được cơ sở dữ liệu cũng không dùng lại được mã.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_customer ON sessions(customer_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS products (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  category  TEXT NOT NULL,
  price_vnd INTEGER NOT NULL CHECK (price_vnd >= 0),
  cost_vnd  INTEGER NOT NULL CHECK (cost_vnd >= 0),
  stock     INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active    INTEGER NOT NULL DEFAULT 1,
  data      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id                    TEXT PRIMARY KEY,
  customer_id           INTEGER NOT NULL REFERENCES customers(id),
  created_at            TEXT NOT NULL,
  payment_method        TEXT NOT NULL,
  payment_state         TEXT NOT NULL,
  card_last4            TEXT,
  fulfillment           TEXT NOT NULL DEFAULT 'packing',
  subtotal_vnd          INTEGER NOT NULL,
  discount_vnd          INTEGER NOT NULL DEFAULT 0,
  personal_discount_vnd INTEGER NOT NULL DEFAULT 0,
  shipping_vnd          INTEGER NOT NULL DEFAULT 0,
  total_vnd             INTEGER NOT NULL,
  promo                 TEXT,
  referral_used         TEXT,
  shipping_option       TEXT NOT NULL,
  ship_name             TEXT NOT NULL DEFAULT '',
  ship_phone            TEXT NOT NULL DEFAULT '',
  ship_address          TEXT NOT NULL DEFAULT '',
  ship_city             TEXT NOT NULL DEFAULT '',
  sample                INTEGER NOT NULL DEFAULT 0,
  payload               TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);

CREATE TABLE IF NOT EXISTS order_items (
  order_id       TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id     TEXT NOT NULL,
  variant        TEXT NOT NULL DEFAULT '',
  qty            INTEGER NOT NULL CHECK (qty > 0),
  unit_price_vnd INTEGER NOT NULL,
  unit_cost_vnd  INTEGER NOT NULL,
  name           TEXT NOT NULL,
  PRIMARY KEY (order_id, product_id, variant)
);
CREATE INDEX IF NOT EXISTS idx_items_product ON order_items(product_id);

CREATE TABLE IF NOT EXISTS events (
  day    TEXT NOT NULL,
  name   TEXT NOT NULL,
  sample INTEGER NOT NULL DEFAULT 0,
  count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, name, sample)
);

-- Lịch sử trò chuyện chỉ lưu cho khách đã đăng nhập, theo từng tài khoản; khách chưa đăng nhập không có dòng nào ở đây.
-- Tự xóa theo hạn lưu và số tin tối đa mỗi người (server/retention.js); xóa tài khoản thì xóa luôn lịch sử.
CREATE TABLE IF NOT EXISTS chat_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('user', 'bot')),
  text        TEXT NOT NULL,
  intent      TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_customer ON chat_messages(customer_id, id);
CREATE INDEX IF NOT EXISTS idx_chat_created ON chat_messages(created_at);

-- Số đếm theo ngày, ý định và nguồn trả lời: không có nội dung, không có danh tính; cả khách chưa đăng nhập cũng được đếm.
CREATE TABLE IF NOT EXISTS chat_stats (
  day    TEXT NOT NULL,
  intent TEXT NOT NULL,
  source TEXT NOT NULL,
  member INTEGER NOT NULL DEFAULT 0,
  count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, intent, source, member)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS shares (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL,
  channel    TEXT NOT NULL,
  ref_code   TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referrals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  referrer_id INTEGER NOT NULL REFERENCES customers(id),
  referred_id INTEGER NOT NULL UNIQUE REFERENCES customers(id),
  order_id    TEXT NOT NULL REFERENCES orders(id),
  created_at  TEXT NOT NULL
);
`;

/** Mở (hoặc tạo) cơ sở dữ liệu. `path` là ':memory:' trong kiểm thử. */
export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  // Tệp mới: cho phép trả trang trống về hệ điều hành sau khi xóa nhiều dòng (PRAGMA incremental_vacuum). Chỉ đặt được trước khi tạo bảng.
  if (path !== ':memory:' && db.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n === 0) db.exec('PRAGMA auto_vacuum = INCREMENTAL;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  dropLegacyChat(db);
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/**
 * Bản cũ lưu tin nhắn theo mã phiên của trình duyệt (kể cả khách chưa đăng nhập). Cách đó không gắn được vào tài khoản nào và không
 * còn đúng chính sách (khách chưa đăng nhập không được lưu), nên bảng cũ bị bỏ; bảng mới theo tài khoản được tạo ở bước sau.
 */
function dropLegacyChat(db) {
  const columns = db.prepare("PRAGMA table_info('chat_messages')").all().map((c) => c.name);
  if (columns.includes('session_id')) db.exec('DROP TABLE chat_messages;');
}

/** Nâng cấp cơ sở dữ liệu tạo từ bản cũ (chưa có tài khoản khách): thêm cột mật khẩu nếu thiếu. */
function migrate(db) {
  const columns = db.prepare('PRAGMA table_info(customers)').all().map((c) => c.name);
  if (!columns.includes('password_hash')) db.exec('ALTER TABLE customers ADD COLUMN password_hash TEXT');
}

/** Chạy `fn` trong một giao dịch: lỗi thì hoàn tác toàn bộ. */
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const rowToProduct = (row) => ({ ...JSON.parse(row.data), id: row.id, name: row.name, category: row.category, priceVnd: row.price_vnd, costVnd: row.cost_vnd, stock: row.stock, active: Boolean(row.active) });

/** Nạp danh mục gốc vào bảng sản phẩm; món đã có (do quản trị sửa) được giữ nguyên. */
export function seedProducts(db, products) {
  const insert = db.prepare('INSERT OR IGNORE INTO products (id, name, category, price_vnd, cost_vnd, stock, active, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  transaction(db, () => {
    for (const p of products) insert.run(p.id, p.name, p.category, p.priceVnd, p.costVnd, p.stock ?? 0, p.active === false ? 0 : 1, JSON.stringify(p));
  });
}

export const listProducts = (db, { all = false } = {}) => db.prepare(`SELECT * FROM products ${all ? '' : 'WHERE active = 1'} ORDER BY rowid`).all().map(rowToProduct);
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
