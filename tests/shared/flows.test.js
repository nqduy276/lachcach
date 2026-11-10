import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPaymentContext } from '#shared/domain/context.js';
import { TRANSITIONS } from '#shared/domain/payment.js';
import { simulate } from '#shared/engine/player.js';
import { FLOW_LIST, getFlow } from '#shared/flows/index.js';

const make = (input) => createPaymentContext({ orderId: 'ORD-TEST01', totalVnd: 690000, ...input });

// VietQR chỉ dành cho khách Việt Nam.
const countryFor = (flow) => (flow.id === 'vietqr' ? 'VN' : 'US');

const ids = (steps) => steps.map((s) => s.id);

// Mỗi kịch bản: [tên, đầu vào, câu trả lời của khách, trạng thái cuối mong đợi, id bước cuối]
const SCENARIOS = [
  ['thẻ: xác thực ngầm, thành công', { method: 'card', country: 'US', pan: '4242424242424242' }, {}, 'SETTLED', 'payout'],
  ['thẻ: OTP đúng', { method: 'card', country: 'US', pan: '4000002760003184' }, { otp: 'passed' }, 'SETTLED', 'payout'],
  ['thẻ: OTP sai', { method: 'card', country: 'US', pan: '4000002760003184' }, { otp: 'failed' }, 'FAILED', '3ds-failed-buyer'],
  ['thẻ: không đủ số dư', { method: 'card', country: 'VN', pan: '4000000000009995' }, {}, 'FAILED', 'decline-buyer'],
  ['thẻ: bị chặn gian lận', { method: 'card', country: 'US', pan: '4100000000000019' }, {}, 'FAILED', 'blocked-notify'],
  ['ví: Face ID đúng', { method: 'wallet', country: 'JP', pan: '4242424242424242' }, { biometric: 'passed' }, 'SETTLED', 'payout'],
  ['ví: khách hủy', { method: 'wallet', country: 'JP', pan: '4242424242424242' }, { biometric: 'cancelled' }, 'CANCELLED', 'sheet-cancelled-buyer'],
  ['ví: không đủ số dư', { method: 'wallet', country: 'DE', pan: '4000000000009995' }, { biometric: 'passed' }, 'FAILED', 'decline-buyer'],
  ['PayPal: khách đồng ý', { method: 'paypal', country: 'DE' }, { paypal: 'approved' }, 'SETTLED', 'pp-credited'],
  ['PayPal: khách hủy', { method: 'paypal', country: 'DE' }, { paypal: 'cancelled' }, 'CANCELLED', 'pp-cancel-buyer'],
  ['VietQR: khách trả tiền', { method: 'vietqr', country: 'VN' }, { scan: 'paid' }, 'SETTLED', 'qr-settled'],
  ['VietQR: mã hết hạn', { method: 'vietqr', country: 'VN' }, { scan: 'expired' }, 'CANCELLED', 'qr-expired-buyer'],
];

for (const [name, input, answers, finalState, lastId] of SCENARIOS) {
  test(`luồng ${name}`, async () => {
    const ctx = make(input);
    const flow = getFlow(input.method);
    const { steps, state } = await simulate(flow, ctx, answers);
    const laneKeys = flow.lanes(ctx).map((l) => l.key);

    assert.equal(state, finalState);
    assert.equal(steps.at(-1).id, lastId);
    assert.equal(new Set(ids(steps)).size, steps.length, 'id bước phải duy nhất');
    for (const s of steps) {
      assert.ok(laneKeys.includes(s.from), `${s.id}: làn gửi "${s.from}" không có trong luồng`);
      assert.ok(laneKeys.includes(s.to), `${s.id}: làn nhận "${s.to}" không có trong luồng`);
      assert.ok(
        flow.phases.some((p) => p.id === s.phase),
        `${s.id}: giai đoạn "${s.phase}" chưa khai báo`,
      );
      assert.ok(s.label.length > 0);
    }
    // Chỉ bước cuối được đánh dấu terminal; luồng thất bại không có tiền về.
    if (finalState !== 'SETTLED') assert.ok(steps.at(-1).terminal);
  });
}

test('luồng thành công có đủ chuỗi sự kiện trạng thái theo thứ tự', async () => {
  const ctx = make({ method: 'card', country: 'US', pan: '4000002760003184' });
  const { steps } = await simulate(getFlow('card'), ctx, { otp: 'passed' });
  const events = steps.map((s) => s.event).filter(Boolean);
  assert.deepEqual(events, ['create', 'require_action', 'authorize', 'capture', 'settle']);
});

test('thẻ quốc tế giá trị lớn buộc phải qua thử thách OTP dù là thẻ thường', async () => {
  const ctx = make({ method: 'card', country: 'US', pan: '4242424242424242', totalVnd: 9000000 });
  assert.equal(ctx.risk.level, 'medium');
  const { steps } = await simulate(getFlow('card'), ctx, { otp: 'passed' });
  assert.ok(ids(steps).includes('3ds-challenge'));
});

test('PayPal luôn có bước quy đổi USD sang VND, kể cả khách ở Việt Nam', async () => {
  const vn = await simulate(getFlow('paypal'), make({ method: 'paypal', country: 'VN' }), { paypal: 'approved' });
  const us = await simulate(getFlow('paypal'), make({ method: 'paypal', country: 'US' }), { paypal: 'approved' });
  assert.ok(ids(vn.steps).includes('pp-fx'));
  assert.ok(ids(us.steps).includes('pp-fx'));
});

test('mọi event dùng trong luồng đều tồn tại trong máy trạng thái', () => {
  const known = new Set(Object.values(TRANSITIONS).flatMap((t) => Object.keys(t)));
  for (const flow of FLOW_LIST) {
    for (const answer of [{}, { otp: 'failed' }]) {
      const ctx = make({ method: flow.id, country: countryFor(flow), pan: '4000002760003184' });
      ctx.gateResult = answer.otp ?? 'passed';
      for (const s of flow.build(ctx)) if (s.event) assert.ok(known.has(s.event), `${flow.id}/${s.id}: ${s.event}`);
    }
  }
});

test('build() là hàm thuần: gọi hai lần cho cùng kết quả', () => {
  for (const flow of FLOW_LIST) {
    const ctx = make({ method: flow.id, country: countryFor(flow), pan: '4242424242424242' });
    ctx.gateResult = 'passed';
    assert.deepEqual(flow.build(ctx), flow.build(ctx));
  }
});
