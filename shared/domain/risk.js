// Chấm điểm rủi ro giống cách PSP/ngân hàng làm: cộng điểm theo tín hiệu, rồi chọn hành động.
// Điểm thấp → xác thực ngầm; trung bình → thử thách OTP; cao → chặn trước khi gọi ngân hàng.

export const RISK_THRESHOLDS = { challenge: 35, block: 75 };

/**
 * @param {{ grossVnd: number, crossBorder: boolean, behaviour: string }} input
 * @returns {{ score: number, level: 'low'|'medium'|'high', reasons: {points:number, text:string}[] }}
 */
export function assessRisk({ grossVnd, crossBorder, behaviour }) {
  const reasons = [{ points: 8, text: 'Điểm nền cho mọi giao dịch mua online (card-not-present)' }];

  if (crossBorder) reasons.push({ points: 18, text: 'Thẻ phát hành ở nước khác với nước của shop' });
  if (grossVnd >= 7_500_000) reasons.push({ points: 30, text: 'Giá trị đơn rất lớn (từ 7,5 triệu ₫)' });
  else if (grossVnd >= 2_500_000) reasons.push({ points: 15, text: 'Giá trị đơn lớn (từ 2,5 triệu ₫)' });
  if (behaviour === 'challenge') reasons.push({ points: 40, text: 'Ngân hàng phát hành luôn yêu cầu xác thực với thẻ này' });
  if (behaviour === 'fraud') reasons.push({ points: 80, text: 'Thẻ nằm trong danh sách nghi gian lận (blocklist)' });

  const score = Math.min(
    99,
    reasons.reduce((sum, r) => sum + r.points, 0),
  );
  const level = score >= RISK_THRESHOLDS.block ? 'high' : score >= RISK_THRESHOLDS.challenge ? 'medium' : 'low';
  return { score, level, reasons };
}

export const RISK_ACTIONS = {
  low: 'Xác thực ngầm (frictionless)',
  medium: 'Thử thách OTP (challenge)',
  high: 'Chặn giao dịch',
};
