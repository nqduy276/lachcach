// Gom mọi dữ kiện của MỘT lần thanh toán vào một đối tượng `ctx`. Các luồng (src/flows) là hàm thuần
// của ctx: cùng ctx → cùng danh sách bước. Nhờ vậy UI, test và script sinh sơ đồ dùng chung một nguồn.

import { COUNTRIES, isCrossBorder } from '../data/countries.js';
import { behaviourForPan } from '../data/testCards.js';
import { SETTLEMENT_CURRENCY, convert, formatMoney, toMinor } from './money.js';
import { cardBin, cardLast4, detectNetwork, digitsOnly, maskPan } from './cards.js';
import { computeFees } from './fees.js';
import { assessRisk } from './risk.js';
import { fakeDigits, fakeId } from './ids.js';

const WALLET_DEFAULT_PAN = '4242424242424242';

/**
 * @param {{ orderId: string, method: 'card'|'paypal'|'wallet'|'vietqr', country: string,
 *           totalVnd: number, pan?: string }} input
 */
export function createPaymentContext({ orderId, method, country, totalVnd, pan }) {
  // PayPal tại Việt Nam không giữ số dư VND: đơn luôn tạo bằng USD rồi shop rút về VND, nên PayPal luôn là giao dịch quốc tế.
  const currency = method === 'paypal' ? 'USD' : COUNTRIES[country].currency;
  const amountMinor = convert(toMinor(totalVnd, 'VND'), 'VND', currency);
  const grossSettleMinor = convert(amountMinor, currency, SETTLEMENT_CURRENCY);
  const crossBorder = method === 'paypal' || isCrossBorder(country);

  const usesCard = method === 'card' || method === 'wallet';
  const cardPan = digitsOnly(usesCard ? (pan || WALLET_DEFAULT_PAN) : '');
  const network = usesCard ? detectNetwork(cardPan) : null;
  const behaviour = usesCard ? behaviourForPan(cardPan) : 'success';
  const risk = method === 'card' ? assessRisk({ grossVnd: grossSettleMinor, crossBorder, behaviour }) : null;

  const seed = orderId;
  const dpanLead = network?.id === 'mastercard' ? '5' : '4';
  const ids = {
    token: fakeId(seed, 'tok', 14),
    paymentId: fakeId(seed, 'pay', 14),
    authCode: fakeId(seed, 'auth', 6, true).slice(5),
    rrn: fakeDigits(seed, 'rrn', 12),
    stan: fakeDigits(seed, 'stan', 6),
    cavv: fakeId(seed, 'cavv', 28).slice(5),
    transId: fakeId(seed, 'tds', 12).slice(4),
    batchId: `BATCH-${fakeDigits(seed, 'batch', 6)}`,
    dpan: dpanLead + fakeDigits(seed, 'dpan', 15),
    cryptogram: fakeId(seed, 'cgm', 24).slice(4),
    paypalOrder: fakeId(seed, 'pp', 17, true).slice(3),
    payerId: fakeId(seed, 'payer', 13, true).slice(6),
    qrRef: fakeDigits(seed, 'qr', 10),
    bankTxn: fakeDigits(seed, 'bank', 12),
  };

  const fees = computeFees({ method, country, grossSettleMinor });

  return {
    orderId,
    method,
    country,
    currency,
    crossBorder,
    amount: { minor: amountMinor, currency },
    settle: { minor: grossSettleMinor, currency: SETTLEMENT_CURRENCY },
    amountText: formatMoney(amountMinor, currency),
    settleText: formatMoney(grossSettleMinor, SETTLEMENT_CURRENCY),
    needsFx: currency !== SETTLEMENT_CURRENCY,
    card: usesCard
      ? { masked: maskPan(cardPan), bin: cardBin(cardPan), last4: cardLast4(cardPan) }
      : null,
    network,
    behaviour,
    risk,
    fees,
    ids,
    /** Kết quả của bước khách tương tác (OTP, đăng nhập PayPal…). `undefined` = chưa trả lời. */
    gateResult: undefined,
  };
}

/** Bản ctx mẫu dùng để sinh sơ đồ và tài liệu (đường thành công). */
export function sampleContext(method, overrides = {}) {
  const base = {
    card: { pan: '4000002760003184', country: 'US' },
    wallet: { pan: '4242424242424242', country: 'US' },
    paypal: { country: 'US' },
    vietqr: { country: 'VN' },
  }[method];
  return createPaymentContext({
    orderId: 'ORD-DEMO01',
    method,
    totalVnd: 690000,
    ...base,
    ...overrides,
  });
}
