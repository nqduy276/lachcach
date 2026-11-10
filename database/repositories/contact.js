// Kho tin nhắn liên hệ gửi từ trang "Liên hệ".

export const insertContactMessage = (db, { name, email, phone, message, createdAt }) =>
  db.prepare('INSERT INTO contact_messages (name, email, phone, message, created_at) VALUES (?, ?, ?, ?, ?)').run(name, email, phone, message, createdAt);

export const listContactMessages = (db, limit = 200) =>
  db
    .prepare('SELECT id, name, email, phone, message, handled, created_at AS createdAt FROM contact_messages ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((m) => ({ ...m, handled: Boolean(m.handled) }));

export const markContactHandled = (db, id, handled) => db.prepare('UPDATE contact_messages SET handled = ? WHERE id = ?').run(handled ? 1 : 0, id).changes > 0;
