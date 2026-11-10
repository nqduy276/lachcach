// Gọi Gemini của Google (Google AI Studio) qua REST bằng fetch có sẵn trong Node, không thêm thư viện.
//   GEMINI_API_KEY      khóa lấy ở https://aistudio.google.com/apikey . Không có khóa thì mọi tính năng AI tắt, cửa hàng dùng luật như cũ.
//   GEMINI_MODEL        mặc định gemini-3.5-flash-lite (gói miễn phí có giới hạn tần suất)
//   GEMINI_DAILY_LIMIT  số lượt gọi tối đa mỗi ngày cho cả cửa hàng (mặc định 300), để không cạn hạn mức miễn phí
//   GEMINI_TIMEOUT_MS   thời gian chờ mỗi lượt (mặc định 8000)
//   GEMINI_ENDPOINT     đổi địa chỉ API nếu Google đổi (mặc định https://generativelanguage.googleapis.com/v1beta)
//
// Quy tắc an toàn:
//   - Khóa chỉ nằm trong tiêu đề x-goog-api-key của yêu cầu gửi đi, không bao giờ ghi vào log, phản hồi hay thông báo lỗi.
//   - Chỉ gửi nội dung đã che email, số điện thoại, mã đơn và mã giới thiệu (redact). Dữ liệu đơn hàng không bao giờ được gửi.
//   - Gói miễn phí của Google có thể dùng nội dung gửi lên để cải thiện sản phẩm của họ, nên giao diện nhắc khách đừng nhập thông tin cá nhân.
//   - Lỗi, quá hạn mức hay trả lời hỏng đều không làm hỏng tính năng: nơi gọi dùng lại câu trả lời theo luật.

import { redactContact } from '#shared/text/privacy.js';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta';

export class AiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** Che thông tin cá nhân trước khi gửi ra ngoài: email, số điện thoại, mã đơn, mã giới thiệu. */
export function redact(text) {
  return redactContact(text)
    .replace(/\bORD-[A-Z0-9]{6}\b/gi, '[mã đơn]')
    .replace(/\bLT-[A-Z0-9]{6}\b/gi, '[mã giới thiệu]');
}

/** Bỏ đường dẫn và định dạng liên kết khỏi câu trả lời của mô hình: khách không bị dẫn tới địa chỉ lạ. */
export function stripLinks(text) {
  return String(text ?? '')
    .replace(/\[([^\]]*)\]\((?:https?:|\/\/)[^)]*\)/gi, '$1')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * @param {{ apiKey?: string, model?: string, endpoint?: string, fetchFn?: typeof fetch, timeoutMs?: number,
 *           dailyLimit?: number, perIpDailyLimit?: number, now?: () => number, log?: (msg: string) => void }} options
 */
export function createGemini({
  apiKey = '',
  model = DEFAULT_MODEL,
  endpoint = DEFAULT_ENDPOINT,
  fetchFn = globalThis.fetch,
  timeoutMs = 8000,
  dailyLimit = 300,
  perIpDailyLimit = 60,
  now = () => Date.now(),
  log = (m) => console.warn(m),
} = {}) {
  const key = String(apiKey ?? '').trim();
  const enabled = Boolean(key && fetchFn);
  const usage = { day: dayOf(now()), total: 0, byIp: new Map() };
  let blockedUntil = 0;
  const lastLogged = new Map();

  const note = (code, message) => {
    const t = now();
    if (t - (lastLogged.get(code) ?? 0) < 5 * 60_000) return;
    lastLogged.set(code, t);
    log(`Gemini: ${message}`);
  };
  const scrub = (text) => (key ? String(text).split(key).join('***') : String(text));

  function reserve(ip) {
    const today = dayOf(now());
    if (usage.day !== today) Object.assign(usage, { day: today, total: 0, byIp: new Map() });
    if (usage.total >= dailyLimit) throw new AiError('quota', 'Đã hết hạn mức AI trong ngày');
    if ((usage.byIp.get(ip) ?? 0) >= perIpDailyLimit) throw new AiError('quota', 'Đã hết hạn mức AI trong ngày cho địa chỉ này');
    usage.total += 1;
    usage.byIp.set(ip, (usage.byIp.get(ip) ?? 0) + 1);
  }

  /**
   * Gửi một yêu cầu và nhận về JSON đã phân tích.
   * @param {{ system: string, messages: { role: 'user'|'model', text: string }[], maxOutputTokens?: number, temperature?: number, ip?: string }} input
   */
  async function generateJson({ system, messages, maxOutputTokens = 1024, temperature = 0.4, ip = 'local' }) {
    if (!enabled) throw new AiError('disabled', 'Chưa cấu hình GEMINI_API_KEY');
    if (now() < blockedUntil) throw new AiError('cooldown', 'AI đang tạm nghỉ do chạm giới hạn');
    reserve(ip);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${endpoint.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
          generationConfig: { temperature, maxOutputTokens, responseMimeType: 'application/json' },
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = scrub(data?.error?.message ?? `HTTP ${res.status}`).slice(0, 300);
        if (res.status === 429) blockedUntil = now() + 60_000;
        note(`http-${res.status}`, `lỗi ${res.status}: ${detail}`);
        throw new AiError(res.status === 429 ? 'rate_limited' : `http_${res.status}`, detail, res.status);
      }
      if (data?.promptFeedback?.blockReason) throw new AiError('blocked', 'Nội dung bị chặn bởi bộ lọc an toàn');
      const parts = data?.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p) => typeof p?.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('')
        .trim();
      if (!text) throw new AiError('empty', 'Mô hình không trả nội dung');
      try {
        return JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
      } catch {
        throw new AiError('bad_output', 'Mô hình trả về không phải JSON');
      }
    } catch (error) {
      if (error instanceof AiError) throw error;
      const aborted = error?.name === 'AbortError';
      note(aborted ? 'timeout' : 'network', aborted ? 'quá thời gian chờ' : `không kết nối được (${scrub(error?.message ?? 'lỗi mạng')})`);
      throw new AiError(aborted ? 'timeout' : 'network', aborted ? 'Quá thời gian chờ' : 'Không kết nối được tới Gemini');
    } finally {
      clearTimeout(timer);
    }
  }

  return { enabled, model, generateJson, usage: () => ({ day: usage.day, total: usage.total, dailyLimit }) };
}

/** Tạo từ biến môi trường. */
export const geminiFromEnv = (env = process.env, extra = {}) =>
  createGemini({
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL || DEFAULT_MODEL,
    endpoint: env.GEMINI_ENDPOINT || DEFAULT_ENDPOINT,
    timeoutMs: Number(env.GEMINI_TIMEOUT_MS) || 8000,
    dailyLimit: Number(env.GEMINI_DAILY_LIMIT) || 300,
    ...extra,
  });
