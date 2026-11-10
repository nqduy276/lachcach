import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TEST_CARDS } from '#shared/data/testCards.js';
import { cvcValid, detectNetwork, expiryValid, formatPan, luhnValid, maskPan } from '#shared/domain/cards.js';
import { buildVietQr, crc16, parseTlv } from '#shared/domain/emvqr.js';
import { computeFees } from '#shared/domain/fees.js';
import { convert, formatMoney, toMinor } from '#shared/domain/money.js';
import { applyEvent, canApply, STATES, TRANSITIONS } from '#shared/domain/payment.js';
import { assessRisk } from '#shared/domain/risk.js';

test('Luhn: mọi thẻ thử đều hợp lệ, số sai bị từ chối', () => {
  for (const card of TEST_CARDS) assert.ok(luhnValid(card.pan), card.pan);
  assert.equal(luhnValid('4242424242424241'), false);
  assert.equal(luhnValid('1234'), false);
});

test('nhận diện mạng thẻ theo BIN', () => {
  assert.equal(detectNetwork('4242424242424242').id, 'visa');
  assert.equal(detectNetwork('5555555555554444').id, 'mastercard');
  assert.equal(detectNetwork('2221000000000009').id, 'mastercard');
  assert.equal(detectNetwork('378282246310005').id, 'amex');
  assert.equal(detectNetwork('9999').id, 'unknown');
});

test('định dạng và che số thẻ', () => {
  assert.equal(formatPan('4242424242424242'), '4242 4242 4242 4242');
  assert.equal(maskPan('4242 4242 4242 4242'), '4242 •••• •••• 4242');
});

test('hạn thẻ và CVC', () => {
  const now = new Date(2026, 5, 15);
  assert.equal(expiryValid('06/26', now), true); // còn hiệu lực hết tháng 6/2026
  assert.equal(expiryValid('05/26', now), false);
  assert.equal(expiryValid('13/30', now), false);
  assert.equal(cvcValid('123', '4242424242424242'), true);
  assert.equal(cvcValid('123', '378282246310005'), false); // Amex cần 4 số
});

test('tiền tệ: minor unit và quy đổi', () => {
  assert.equal(toMinor(12.34, 'USD'), 1234);
  assert.equal(toMinor(1500, 'JPY'), 1500);
  assert.equal(convert(2540000, 'VND', 'USD'), 10000); // 2.540.000 ₫ = 100,00 $
  assert.equal(convert(100, 'USD', 'USD'), 100);
  assert.match(formatMoney(1250000, 'VND'), /1\.250\.000/);
});

test('máy trạng thái: đường hợp lệ và không hợp lệ', () => {
  let s = STATES.INIT;
  for (const e of ['create', 'authorize', 'capture', 'settle']) s = applyEvent(s, e);
  assert.equal(s, 'SETTLED');
  assert.throws(() => applyEvent('AUTHORIZED', 'settle'), /không hợp lệ/);
  assert.equal(canApply('CREATED', 'fail'), true);
  // trạng thái kết thúc không có lối ra
  for (const t of ['SETTLED', 'FAILED', 'CANCELLED']) assert.deepEqual(TRANSITIONS[t], {});
});

test('chấm điểm rủi ro theo ba mức', () => {
  assert.equal(assessRisk({ grossVnd: 500000, crossBorder: false, behaviour: 'success' }).level, 'low');
  assert.equal(assessRisk({ grossVnd: 3000000, crossBorder: true, behaviour: 'success' }).level, 'medium');
  assert.equal(assessRisk({ grossVnd: 500000, crossBorder: true, behaviour: 'challenge' }).level, 'medium');
  assert.equal(assessRisk({ grossVnd: 500000, crossBorder: false, behaviour: 'fraud' }).level, 'high');
});

test('phí: tổng phí + tiền thực nhận = tổng tiền, VietQR không có biểu phí quốc tế', () => {
  for (const method of ['card', 'wallet', 'paypal']) {
    for (const country of ['VN', 'US', 'JP', 'DE']) {
      const f = computeFees({ method, country, grossSettleMinor: 1000000 });
      assert.equal(f.totalFeeMinor + f.netMinor, 1000000, `${method}/${country}`);
      assert.ok(f.feePct > 0 && f.feePct < 0.12, `${method}/${country}: ${f.feePct}`);
      // PayPal tại Việt Nam luôn đi đường quốc tế và quy đổi USD, các phương thức khác chỉ khi khách ở nước ngoài
      assert.equal(f.fxApplied, method === 'paypal' || country !== 'VN');
      assert.equal(f.crossBorder, method === 'paypal' || country !== 'VN');
    }
  }
  assert.equal(computeFees({ method: 'vietqr', country: 'US', grossSettleMinor: 1000000 }), null);
  const qr = computeFees({ method: 'vietqr', country: 'VN', grossSettleMinor: 1000000 });
  assert.equal(qr.totalFeeMinor, 4000); // 1.000 ₫ cố định + 0,3%
  // thẻ quốc tế đắt hơn thẻ nội địa
  const dom = computeFees({ method: 'card', country: 'VN', grossSettleMinor: 1000000 });
  const intl = computeFees({ method: 'card', country: 'US', grossSettleMinor: 1000000 });
  assert.ok(intl.totalFeeMinor > dom.totalFeeMinor);
});

test('EMVCo QR: CRC16 đúng vector chuẩn và chuỗi QR tự nhất quán', () => {
  assert.equal(crc16('123456789'), '29B1'); // vector kiểm tra CRC-16/CCITT-FALSE
  const qr = buildVietQr({ amountVnd: 690000, orderRef: 'ORD-DEMO01' });
  assert.match(qr, /^000201010212/);
  const body = qr.slice(0, -4);
  assert.equal(qr.slice(-4), crc16(body));
  const fields = Object.fromEntries(parseTlv(qr).map((f) => [f.tag, f.value]));
  assert.equal(fields['53'], '704');
  assert.equal(fields['54'], '690000');
  assert.equal(fields['58'], 'VN');
  assert.ok(fields['38'].startsWith('0010A000000727'));
});
