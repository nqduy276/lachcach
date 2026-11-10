// Cấu hình chạy của máy chủ, đọc từ biến môi trường.
//
//   STORE_MODE         "live": cửa hàng bán hàng thật (thanh toán khi nhận hàng và chuyển khoản, chủ cửa hàng xác nhận tiền).
//                      Mặc định "demo": giữ phần mô phỏng thanh toán (thẻ, PayPal, ví, VietQR) dùng để trình diễn cho môn học.
//   ORDER_EXPIRE_HOURS đơn chuyển khoản chưa thấy tiền sau số giờ này thì tự hủy và trả lại tồn kho (mặc định 24)
//   ORDER_WEBHOOK_URL  địa chỉ nhận thông báo đơn mới và tin nhắn liên hệ (Zapier, Make, Discord, Slack...); trống thì không gửi
//   BACKUP_KEEP        số bản sao lưu hằng ngày giữ lại (mặc định 14)

const int = (value, fallback, min, max) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

const httpUrl = (value) => {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
};

export function loadConfig(env = process.env) {
  const mode = env.STORE_MODE === 'live' ? 'live' : 'demo';
  return {
    mode,
    live: mode === 'live',
    expireHours: int(env.ORDER_EXPIRE_HOURS, 24, 1, 720),
    webhookUrl: httpUrl(env.ORDER_WEBHOOK_URL),
    backupKeep: int(env.BACKUP_KEEP, 14, 1, 365),
    adminMinLength: 12,
  };
}
