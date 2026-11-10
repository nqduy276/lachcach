// Nâng cấp cơ sở dữ liệu tạo từ các bản cũ lên lược đồ hiện tại. Chạy mỗi lần mở, sau khi lược đồ đã được tạo; mỗi bước tự kiểm tra
// xem còn cần làm không nên chạy lại nhiều lần vẫn an toàn.

/**
 * Bản cũ lưu tin nhắn theo mã phiên của trình duyệt (kể cả khách chưa đăng nhập). Cách đó không gắn được vào tài khoản nào và không
 * còn đúng chính sách (khách chưa đăng nhập không được lưu), nên bảng cũ bị bỏ; bảng mới theo tài khoản được tạo ở bước sau.
 */
export function dropLegacyChat(db) {
  const columns = db
    .prepare("PRAGMA table_info('chat_messages')")
    .all()
    .map((c) => c.name);
  if (columns.includes('session_id')) db.exec('DROP TABLE chat_messages;');
}

/** Nâng cấp cơ sở dữ liệu tạo từ bản cũ (chưa có tài khoản khách): thêm cột mật khẩu nếu thiếu. */
export function migrate(db) {
  const columns = db
    .prepare('PRAGMA table_info(customers)')
    .all()
    .map((c) => c.name);
  if (!columns.includes('password_hash')) db.exec('ALTER TABLE customers ADD COLUMN password_hash TEXT');
}
