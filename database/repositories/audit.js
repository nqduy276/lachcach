// Kho nhật ký thao tác của quản trị viên.

export const insertAudit = (db, { at, action, target, detail }) =>
  db.prepare('INSERT INTO audit_log (at, action, target, detail) VALUES (?, ?, ?, ?)').run(at, action, target, detail);

export const listAudit = (db, limit = 100) => db.prepare('SELECT id, at, action, target, detail FROM audit_log ORDER BY id DESC LIMIT ?').all(limit);
