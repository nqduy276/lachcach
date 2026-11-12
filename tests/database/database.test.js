// Cơ sở dữ liệu: toàn vẹn và khóa ngoại, nâng cấp từ bản cũ, giao dịch, tồn kho khi nhiều đơn đến cùng lúc, sao lưu khôi phục được, xóa dữ liệu mẫu.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { createApp } from '#backend/app.js';
import { openDb, transaction } from '#database/connection.js';
import { snapshot } from '#database/backup.js';
import { getProduct, saveProduct, seedProducts, upsertCustomer } from '#database/repositories/index.js';
import { clearDemo, seedDemo } from '#database/seeds/demo.js';
import { PRODUCTS } from '#shared/data/catalog.js';

import { order, startLive } from '../backend/helpers.js';

const tables = (db) =>
  db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((t) => t.name);
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const healthy = (db) => {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
};
const tempFile = (name = 'lachtach.db') => join(mkdtempSync(join(tmpdir(), 'lachtach-db-')), name);

test('lược đồ: đủ 15 bảng, bật khóa ngoại, toàn vẹn sau khi nạp danh mục và dữ liệu mẫu', () => {
  const db = openDb(':memory:');
  createApp({ db });
  seedDemo(db);
  assert.deepEqual(tables(db), [
    'audit_log',
    'chat_messages',
    'chat_stats',
    'contact_messages',
    'customers',
    'events',
    'order_items',
    'orders',
    'products',
    'referrals',
    'reviews',
    'sessions',
    'settings',
    'shares',
    'uploads',
  ]);
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.equal(count(db, 'products'), PRODUCTS.length);
  healthy(db);
});

test('khóa ngoại được thực thi: không tạo được đơn cho khách không tồn tại', () => {
  const db = openDb(':memory:');
  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO orders (id, customer_id, created_at, payment_method, payment_state, subtotal_vnd, total_vnd, shipping_option, payload)
           VALUES ('ORD-FK0001', 999, '2026-11-12T00:00:00Z', 'cod', 'PENDING', 0, 0, 'standard', '{}')`,
        )
        .run(),
    /FOREIGN KEY/i,
  );
});

test('tệp trên đĩa: dùng WAL, dữ liệu còn nguyên sau khi đóng và mở lại, mở nhiều lần không đổi lược đồ', () => {
  const file = tempFile();
  const first = openDb(file);
  assert.equal(first.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  seedProducts(first, PRODUCTS);
  saveProduct(first, { ...getProduct(first, 'tra-sen'), priceVnd: 399_000, stock: 5 });
  first.close();

  const again = openDb(file);
  seedProducts(again, PRODUCTS); // nạp lại không ghi đè chỉnh sửa
  assert.deepEqual(
    { price: getProduct(again, 'tra-sen').priceVnd, stock: getProduct(again, 'tra-sen').stock, rows: count(again, 'products') },
    { price: 399_000, stock: 5, rows: PRODUCTS.length },
  );
  const before = tables(again);
  again.close();
  const third = openDb(file);
  assert.deepEqual(tables(third), before);
  healthy(third);
  third.close();
});

test('nâng cấp từ bản cũ: thêm cột mật khẩu, bỏ bảng trò chuyện theo phiên, giữ dữ liệu khách', () => {
  const file = tempFile();
  const old = new DatabaseSync(file);
  old.exec(`
    CREATE TABLE customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', referral_code TEXT NOT NULL UNIQUE,
      referred_by INTEGER REFERENCES customers(id), sample INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    );
    CREATE TABLE chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL);
    INSERT INTO customers (email, full_name, referral_code, created_at) VALUES ('cu@example.com', 'Khách Cũ', 'LT-ABC123', '2026-01-01T00:00:00Z');
    INSERT INTO chat_messages (session_id, role, text, created_at) VALUES ('s1', 'user', 'xin chào', '2026-01-01T00:00:00Z');
  `);
  old.close();

  const db = openDb(file);
  const columns = db
    .prepare('PRAGMA table_info(customers)')
    .all()
    .map((c) => c.name);
  assert.ok(columns.includes('password_hash'));
  assert.equal(db.prepare("SELECT full_name FROM customers WHERE email = 'cu@example.com'").get().full_name, 'Khách Cũ');
  const chat = db
    .prepare("PRAGMA table_info('chat_messages')")
    .all()
    .map((c) => c.name);
  assert.ok(chat.includes('customer_id') && !chat.includes('session_id'));
  healthy(db);
  db.close();
});

test('giao dịch: lỗi giữa chừng thì hoàn tác toàn bộ', () => {
  const db = openDb(':memory:');
  assert.throws(() =>
    transaction(db, () => {
      upsertCustomer(db, { email: 'a@example.com', fullName: 'A', phone: '', address: '', city: '' });
      upsertCustomer(db, { email: 'b@example.com', fullName: 'B', phone: '', address: '', city: '' });
      throw new Error('hỏng giữa chừng');
    }),
  );
  assert.equal(count(db, 'customers'), 0);
  transaction(db, () => upsertCustomer(db, { email: 'c@example.com', fullName: 'C', phone: '', address: '', city: '' }));
  assert.equal(count(db, 'customers'), 1);
});

test('tồn kho: năm đơn đến cùng lúc cho món còn ba thì đúng ba đơn được nhận, kho về 0 và không âm', async () => {
  const s = await startLive();
  try {
    saveProduct(s.db, { ...getProduct(s.db, 'ca-phe-robusta'), stock: 3 });
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => s.call('POST', '/api/orders', order(`ORD-STK00${n}`, { lines: [{ id: 'ca-phe-robusta', variant: 'Hạt nguyên', qty: 1 }] }))),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 201, 409, 409]);
    assert.equal(getProduct(s.db, 'ca-phe-robusta').stock, 0);
    assert.equal(s.db.prepare("SELECT COALESCE(SUM(qty), 0) AS n FROM order_items WHERE product_id = 'ca-phe-robusta'").get().n, 3);
    healthy(s.db);
  } finally {
    await s.close();
  }
});

test('sao lưu: bản sao mở được, toàn vẹn và đủ số dòng như bản gốc', () => {
  const file = tempFile();
  const db = openDb(file);
  createApp({ db });
  seedDemo(db, { days: 30, customers: 20 });
  const copy = join(mkdtempSync(join(tmpdir(), 'lachtach-bk-')), 'ban-sao.db');
  snapshot(db, copy);

  const restored = new DatabaseSync(copy);
  for (const t of ['products', 'customers', 'orders', 'order_items', 'reviews']) assert.equal(count(restored, t), count(db, t), t);
  healthy(restored);
  restored.close();
  db.close();
});

test('xóa dữ liệu mẫu: đơn và khách thật còn nguyên, không sót khóa ngoại treo', async () => {
  const s = await startLive();
  try {
    await s.call('POST', '/api/orders', order('ORD-THAT01'));
    seedDemo(s.db, { days: 20, customers: 15 });
    assert.ok(count(s.db, 'orders') > 1);

    clearDemo(s.db);
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM customers WHERE sample = 1').get().n, 0);
    assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM customers WHERE email = ?').get('minh.anh@example.com').n, 1);
    healthy(s.db);
  } finally {
    await s.close();
  }
});
