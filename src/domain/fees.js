// Tính cách chia phí của một giao dịch. Shop nhận tiền bằng VND, nên mọi số ở đây là VND.

import { FEE_SCHEDULES } from '../data/feeSchedules.js';
import { COUNTRIES, isCrossBorder } from '../data/countries.js';
import { SETTLEMENT_CURRENCY, convert, toMinor } from './money.js';

/**
 * @param {{ method: string, country: string, grossSettleMinor: number }} input
 *   grossSettleMinor: số tiền shop được ghi nhận (VND) TRƯỚC khi trừ phí.
 * @returns {null | { lines: object[], totalFeeMinor: number, netMinor: number, grossMinor: number,
 *   feePct: number, crossBorder: boolean, fxApplied: boolean }}
 */
export function computeFees({ method, country, grossSettleMinor }) {
  const schedule = FEE_SCHEDULES[method];
  if (!schedule) throw new Error(`Không có biểu phí cho phương thức: ${method}`);

  // PayPal tại Việt Nam luôn đi đường quốc tế (xem feeSchedules.js), các phương thức khác tùy nước của khách.
  const crossBorder = Boolean(schedule.alwaysCrossBorder) || isCrossBorder(country);
  const list = crossBorder ? schedule.international : schedule.domestic;
  if (!list) return null;

  const lines = list.map((f) => {
    const fixedMinor =
      f.fixedVnd ?? (f.fixedUsd ? convert(toMinor(f.fixedUsd, 'USD'), 'USD', SETTLEMENT_CURRENCY) : 0);
    return {
      key: f.key,
      label: f.label,
      party: f.party,
      note: f.note,
      pct: f.pct,
      fixedMinor,
      amountMinor: Math.round(grossSettleMinor * f.pct) + fixedMinor,
    };
  });

  // Quy đổi tiền tệ phát sinh khi khách trả bằng ngoại tệ còn shop nhận VND, và với PayPal thì luôn có (PayPal giữ USD).
  const fxApplied = (Boolean(schedule.alwaysCrossBorder) || COUNTRIES[country].currency !== SETTLEMENT_CURRENCY) && schedule.fxMarkupPct > 0;
  if (fxApplied) {
    lines.push({
      key: 'fx',
      label: 'Chênh lệch tỷ giá khi quy đổi sang VND',
      party: 'fx',
      note: 'Ngân hàng/PSP quy đổi theo tỷ giá kém hơn tỷ giá gốc một khoản nhỏ.',
      pct: schedule.fxMarkupPct,
      fixedMinor: 0,
      amountMinor: Math.round(grossSettleMinor * schedule.fxMarkupPct),
    });
  }

  const totalFeeMinor = lines.reduce((sum, l) => sum + l.amountMinor, 0);
  return {
    lines,
    totalFeeMinor,
    netMinor: grossSettleMinor - totalFeeMinor,
    grossMinor: grossSettleMinor,
    feePct: grossSettleMinor ? totalFeeMinor / grossSettleMinor : 0,
    crossBorder,
    fxApplied,
  };
}

/** Gom các dòng phí theo bên nhận để vẽ biểu đồ "tiền đi về đâu". */
export function feesByParty(fees) {
  const map = new Map();
  for (const line of fees.lines) map.set(line.party, (map.get(line.party) ?? 0) + line.amountMinor);
  return [...map.entries()].map(([party, amountMinor]) => ({ party, amountMinor }));
}
