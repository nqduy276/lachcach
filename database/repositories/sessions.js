// Kho phiên đăng nhập của khách. Chỉ lưu bản băm SHA-256 của mã, nên đọc được bảng này cũng không dùng lại được mã.

export const purgeSessionsBefore = (db, iso) => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(iso);

export const insertSession = (db, { tokenHash, customerId, createdAt, expiresAt }) =>
  db.prepare('INSERT INTO sessions (token_hash, customer_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(tokenHash, customerId, createdAt, expiresAt);

export const findSession = (db, tokenHash) => db.prepare('SELECT customer_id, expires_at FROM sessions WHERE token_hash = ?').get(tokenHash) ?? null;

export const deleteSession = (db, tokenHash) => db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
