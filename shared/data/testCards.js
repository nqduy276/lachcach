// Thẻ thử. Đây là các số thử nghiệm công khai (dùng ở môi trường sandbox của nhiều cổng thanh toán),
// không phải thẻ thật. `behaviour` quyết định kịch bản ngân hàng phát hành "giả" sẽ chạy.

export const TEST_CARDS = [
  { pan: '4242424242424242', behaviour: 'success', label: 'Visa: thành công, xác thực ngầm' },
  { pan: '4000002760003184', behaviour: 'challenge', label: 'Visa: ngân hàng yêu cầu OTP (3-D Secure)' },
  { pan: '5555555555554444', behaviour: 'success', label: 'Mastercard: thành công' },
  { pan: '4000000000009995', behaviour: 'insufficient_funds', label: 'Visa: không đủ số dư (mã 51)' },
  { pan: '4100000000000019', behaviour: 'fraud', label: 'Visa: bị chặn vì nghi gian lận' },
];

export const BEHAVIOUR_LABELS = {
  success: 'Thành công',
  challenge: 'Yêu cầu OTP',
  insufficient_funds: 'Không đủ số dư',
  fraud: 'Nghi gian lận',
};

export function behaviourForPan(pan) {
  const digits = String(pan ?? '').replace(/\D/g, '');
  return TEST_CARDS.find((c) => c.pan === digits)?.behaviour ?? 'success';
}
