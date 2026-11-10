// Dọn dữ liệu trò chuyện: xóa theo hạn lưu và theo lô, dùng chỉ mục, không đụng dữ liệu còn hạn; bảng cũ theo mã phiên bị bỏ khi nâng cấp.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { purgeChat, purgeSessions, RETENTION, retentionFromEnv, runMaintenance, startMaintenance } from '#backend/jobs/retention.js';
import { openDb } from '#database/connection.js';
import { bumpChatStat, saveChatTurn, upsertCustomer } from '#database/repositories/index.js';

const NOW = Date.parse('2026-10-06T10:00:00Z');
const DAY = 86_400_000;
const ago = (days) => new Date(NOW - days * DAY).toISOString();

function seed(db, perCustomer, days) {
  const c = upsertCustomer(db, { email: `k${Math.random().toString(36).slice(2, 8)}@example.com`, fullName: 'Khách thử' });
  const insert = db.prepare('INSERT INTO chat_messages (customer_id, role, text, created_at) VALUES (?, ?, ?, ?)');
  for (let i = 0; i < perCustomer; i++) insert.run(c.id, i % 2 ? 'bot' : 'user', `tin ${i}`, ago(days));
  return c;
}
const count = (db, table = 'chat_messages') => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('dọn trò chuyện: chỉ xóa tin quá hạn lưu, theo lô, báo còn dư để lượt sau chạy tiếp', () => {
  const db = openDb(':memory:');
  seed(db, 10, 45); // quá hạn (30 ngày)
  const fresh = seed(db, 6, 2); // còn hạn
  assert.equal(count(db), 16);

  const first = purgeChat(db, { now: NOW, batch: 3, maxBatches: 2 });
  assert.deepEqual(first, { deleted: 6, more: true }); // hết hai lô, còn dư
  assert.equal(count(db), 10);
  const rest = purgeChat(db, { now: NOW, batch: 3, maxBatches: 20 });
  assert.deepEqual(rest, { deleted: 4, more: false });
  assert.equal(count(db), 6);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE customer_id = ?').get(fresh.id).n, 6);
  assert.deepEqual(purgeChat(db, { now: NOW }), { deleted: 0, more: false });
});

test('dọn trò chuyện: câu lệnh xóa và câu lệnh cắt số tin mỗi người đi theo chỉ mục, không quét cả bảng', () => {
  const db = openDb(':memory:');
  const plan = (sql, ...args) =>
    db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .all(...args)
      .map((r) => r.detail)
      .join(' | ');
  assert.match(plan('SELECT id FROM chat_messages WHERE created_at < ? ORDER BY created_at LIMIT ?', 'x', 5), /idx_chat_created/);
  assert.match(plan('SELECT id FROM chat_messages WHERE customer_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?', 1, 50), /idx_chat_customer/);
  assert.match(plan('SELECT rowid FROM sessions WHERE expires_at < ? LIMIT ?', 'x', 5), /idx_sessions_expires/);
  assert.match(plan('SELECT role FROM chat_messages WHERE customer_id = ? AND created_at >= ? ORDER BY id DESC LIMIT 20', 1, 'x'), /idx_chat_customer/);
});

test('cắt số tin mỗi người lúc ghi: giữ tin mới nhất, người khác không bị ảnh hưởng', () => {
  const db = openDb(':memory:');
  const a = upsertCustomer(db, { email: 'a@example.com', fullName: 'A' });
  const b = upsertCustomer(db, { email: 'b@example.com', fullName: 'B' });
  saveChatTurn(db, b.id, { user: 'của B', bot: 'trả lời B' }, { keep: 4 });
  for (let i = 1; i <= 5; i++) saveChatTurn(db, a.id, { user: `câu ${i}`, bot: `đáp ${i}`, intent: 'x' }, { keep: 4 });
  const mine = db
    .prepare('SELECT text FROM chat_messages WHERE customer_id = ? ORDER BY id')
    .all(a.id)
    .map((r) => r.text);
  assert.deepEqual(mine, ['câu 4', 'đáp 4', 'câu 5', 'đáp 5']);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE customer_id = ?').get(b.id).n, 2);
});

test('xóa tài khoản thì xóa luôn lịch sử trò chuyện và phiên của khách đó', () => {
  const db = openDb(':memory:');
  const c = upsertCustomer(db, { email: 'xoa@example.com', fullName: 'Xóa' });
  saveChatTurn(db, c.id, { user: 'chào', bot: 'chào bạn' });
  db.prepare('INSERT INTO sessions (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run('h', c.id, ago(1), ago(-29));
  db.prepare('DELETE FROM customers WHERE id = ?').run(c.id);
  assert.equal(count(db), 0);
  assert.equal(count(db, 'sessions'), 0);
});

test('một lượt dọn: tin quá hạn, phiên hết hạn và số đếm quá cũ; số đếm và phiên còn hạn được giữ', () => {
  const db = openDb(':memory:');
  const c = seed(db, 4, 40);
  seed(db, 2, 1);
  const insert = db.prepare('INSERT INTO sessions (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)');
  insert.run('het-han', c.id, ago(40), ago(10));
  insert.run('con-han', c.id, ago(1), ago(-29));
  bumpChatStat(db, { day: ago(500).slice(0, 10), intent: 'shipping', source: 'rules', member: false });
  bumpChatStat(db, { day: ago(3).slice(0, 10), intent: 'shipping', source: 'rules', member: true });

  const r = runMaintenance(db, { now: NOW });
  assert.deepEqual({ chat: r.chat, sessions: r.sessions, stats: r.stats, more: r.more }, { chat: 4, sessions: 1, stats: 1, more: false });
  assert.ok(r.ms >= 0);
  assert.equal(count(db), 2);
  assert.deepEqual(
    db
      .prepare('SELECT token_hash FROM sessions')
      .all()
      .map((x) => x.token_hash),
    ['con-han'],
  );
  assert.equal(count(db, 'chat_stats'), 1);
  assert.equal(purgeSessions(db, { now: NOW }).deleted, 0);
  assert.deepEqual(runMaintenance(db, { now: NOW }).deleted, 0); // chạy lại không còn gì để xóa
});

test('cấu hình hạn lưu từ biến môi trường: giá trị hợp lệ được nhận, giá trị lạ dùng mặc định', () => {
  assert.deepEqual({ d: retentionFromEnv({}).chatRetentionDays, k: retentionFromEnv({}).chatKeepPerCustomer }, { d: 30, k: 50 });
  const set = retentionFromEnv({ CHAT_RETENTION_DAYS: '14', CHAT_KEEP_MESSAGES: '20' });
  assert.deepEqual({ d: set.chatRetentionDays, k: set.chatKeepPerCustomer, batch: set.batch }, { d: 14, k: 20, batch: RETENTION.batch });
  for (const bad of ['0', '-3', 'abc', '1.5', '9999', '']) assert.equal(retentionFromEnv({ CHAT_RETENTION_DAYS: bad }).chatRetentionDays, 30);
  assert.equal(retentionFromEnv({ CHAT_KEEP_MESSAGES: '1' }).chatKeepPerCustomer, 50);
});

test('dọn nền: chạy theo hẹn, ghi nhật ký khi có xóa, dừng được', async () => {
  const db = openDb(':memory:');
  seed(db, 4, 90);
  const lines = [];
  const job = startMaintenance(db, { firstMs: 10, everyMs: 60_000, log: (l) => lines.push(l) });
  await new Promise((r) => setTimeout(r, 120));
  job.stop();
  assert.equal(count(db), 0);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /4 tin trò chuyện/);
  assert.equal(job.runNow().deleted, 0);
});

test('nâng cấp: bảng trò chuyện cũ theo mã phiên bị bỏ (không gắn được vào tài khoản); tệp mới có auto_vacuum', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'lachtach-')), 'cu.db');
  const old = new DatabaseSync(file);
  old.exec(
    "CREATE TABLE chat_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, role TEXT NOT NULL, text TEXT NOT NULL, intent TEXT, created_at TEXT NOT NULL); INSERT INTO chat_messages (session_id, role, text, created_at) VALUES ('s-1', 'user', 'tin cũ của một khách vãng lai', '2026-01-01T00:00:00Z');",
  );
  old.close();
  const db = openDb(file);
  assert.deepEqual(
    db
      .prepare("PRAGMA table_info('chat_messages')")
      .all()
      .map((c) => c.name),
    ['id', 'customer_id', 'role', 'text', 'intent', 'created_at'],
  );
  assert.equal(count(db), 0);
  db.close();

  const fresh = openDb(join(mkdtempSync(join(tmpdir(), 'lachtach-')), 'moi.db'));
  assert.equal(fresh.prepare('PRAGMA auto_vacuum').get().auto_vacuum, 2); // INCREMENTAL
  assert.equal(runMaintenance(fresh, { now: NOW }).deleted, 0);
  fresh.close();
});
