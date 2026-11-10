// Kho ảnh tải lên: lưu nguyên dạng nhị phân trong cơ sở dữ liệu để sao lưu cùng một tệp.

export const insertUpload = (db, { id, mime, data, createdAt }) =>
  db.prepare('INSERT INTO uploads (id, mime, data, created_at) VALUES (?, ?, ?, ?)').run(id, mime, data, createdAt);

export const findUpload = (db, id) => db.prepare('SELECT mime, data FROM uploads WHERE id = ?').get(String(id).replace(/[^a-f0-9]/g, '')) ?? null;
