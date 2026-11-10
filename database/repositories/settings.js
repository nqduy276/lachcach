// Kho cài đặt cửa hàng: mỗi khóa một dòng, giá trị là JSON.

export const settingRows = (db) => db.prepare('SELECT key, value FROM settings').all();

/** Ghi các cặp [khóa, giá trị đã mã hóa JSON] trong một lượt. */
export function upsertSettings(db, entries, at) {
  const upsert = db.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  );
  for (const [key, value] of entries) upsert.run(key, value, at);
}
