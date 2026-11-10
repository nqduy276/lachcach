// Báo cho chủ cửa hàng khi có đơn mới hoặc tin nhắn liên hệ: gửi một yêu cầu JSON tới ORDER_WEBHOOK_URL (Zapier, Make, Discord, Slack...).
// Thân gồm `text` và `content` (Slack, Discord đọc được), cùng `event` và `data` để tự xử lý. Lỗi mạng chỉ bị bỏ qua, không làm hỏng đơn.

export function createNotifier({ url = '', fetchFn = globalThis.fetch?.bind(globalThis) } = {}) {
  return (event, text, data = {}) => {
    if (!url || !fetchFn) return;
    const body = JSON.stringify({ event, text, content: text, at: new Date().toISOString(), data });
    fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(5000) }).catch(() => {});
  };
}
