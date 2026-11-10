// Lược đồ SQLite của Lách Tách (DDL). Mọi câu lệnh dùng IF NOT EXISTS nên chạy lại nhiều lần vẫn an toàn;
// việc nâng cấp một cơ sở dữ liệu cũ nằm ở migrations.js.
//
// Nhóm bảng:
//   khách hàng      customers, sessions
//   bán hàng        products, orders, order_items, reviews
//   trợ lý          chat_messages, chat_stats
//   vận hành        settings, contact_messages, audit_log, uploads
//   số đếm ẩn danh  events, shares, referrals

export const SCHEMA = `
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
-- Tự xóa theo hạn lưu và số tin tối đa mỗi người (backend/jobs/retention.js); xóa tài khoản thì xóa luôn lịch sử.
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

-- Thông tin và cấu hình cửa hàng do chủ cửa hàng sửa trong khu quản trị (thông tin pháp lý, tài khoản nhận tiền, cách thanh toán).
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Đánh giá sản phẩm: mỗi khách một đánh giá cho mỗi sản phẩm; chỉ khách đã mua (đơn đã thanh toán) mới viết được.
CREATE TABLE IF NOT EXISTS reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  TEXT NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title       TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  sample      INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  UNIQUE (product_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id, id);

-- Tin nhắn khách gửi từ trang Liên hệ.
CREATE TABLE IF NOT EXISTS contact_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT NOT NULL DEFAULT '',
  message    TEXT NOT NULL,
  handled    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contact_created ON contact_messages(created_at);

-- Nhật ký thao tác của quản trị viên (đổi trạng thái đơn, sửa sản phẩm, đổi cài đặt).
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT NOT NULL,
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);

-- Ảnh sản phẩm do chủ cửa hàng tải lên (lưu ngay trong cơ sở dữ liệu để sao lưu một tệp là đủ).
CREATE TABLE IF NOT EXISTS uploads (
  id         TEXT PRIMARY KEY,
  mime       TEXT NOT NULL,
  data       BLOB NOT NULL,
  created_at TEXT NOT NULL
);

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
