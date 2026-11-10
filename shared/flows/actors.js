// Các "làn" (lane) của sơ đồ tuần tự: mỗi bên tham gia là một làn.

export const ACTORS = {
  buyer: { name: 'Khách hàng', sub: 'Chủ thẻ' },
  merchant: { name: 'Website bán hàng', sub: 'Merchant' },
  psp: { name: 'Cổng thanh toán', sub: 'PSP / Gateway' },
  acquirer: { name: 'Ngân hàng thanh toán', sub: 'Acquirer' },
  network: { name: 'Mạng thẻ', sub: 'Visa / Mastercard' },
  issuer: { name: 'Ngân hàng phát hành', sub: 'Issuer' },
  paypal: { name: 'PayPal', sub: 'Ví trung gian' },
  funding: { name: 'Nguồn tiền', sub: 'Số dư, ngân hàng hoặc thẻ' },
  bank: { name: 'Ngân hàng của cửa hàng', sub: 'Nhận tiền' },
  wallet: { name: 'Ví trên điện thoại', sub: 'Apple Pay / Google Pay' },
  napas: { name: 'NAPAS', sub: 'Chuyển mạch liên ngân hàng' },
  buyerBank: { name: 'Ngân hàng của khách', sub: 'App ngân hàng' },
  merchantBank: { name: 'Ngân hàng của cửa hàng', sub: 'Ngân hàng thụ hưởng' },
};

/** Trả về danh sách làn theo thứ tự `keys`; làn mạng thẻ hiển thị đúng tên mạng của thẻ. */
export function lanes(keys, ctx) {
  return keys.map((key) => {
    const actor = { key, ...ACTORS[key] };
    if (key === 'network' && ctx?.network?.id && ctx.network.id !== 'unknown') actor.sub = ctx.network.label;
    return actor;
  });
}
