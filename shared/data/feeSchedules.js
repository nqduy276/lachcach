// Biểu phí MINH HỌA để học cơ chế chia phí. Không phải báo giá của bất kỳ tổ chức nào, trừ dòng PayPal
// (lấy từ trang phí merchant của PayPal Việt Nam: giao dịch thương mại quốc tế 4,40% + phí cố định 0,30 USD;
// trang ghi cập nhật 28/05/2026, https://www.paypal.com/vn/webapps/mpp/merchant-fees; nên kiểm tra lại trước khi dùng thật).
//
// Mỗi khoản phí: { key, label, party, pct (tỷ lệ trên tổng tiền), fixedVnd | fixedUsd (phí cố định), note }

export const PARTIES = {
  issuer: { label: 'Ngân hàng phát hành (issuer)', color: 'var(--c-issuer)' },
  network: { label: 'Mạng thẻ (Visa/Mastercard)', color: 'var(--c-network)' },
  acquirer: { label: 'Ngân hàng thanh toán / PSP', color: 'var(--c-acquirer)' },
  fx: { label: 'Chênh lệch tỷ giá', color: 'var(--c-fx)' },
  paypal: { label: 'PayPal', color: 'var(--c-paypal)' },
  napas: { label: 'NAPAS', color: 'var(--c-napas)' },
  bank: { label: 'Ngân hàng của cửa hàng', color: 'var(--c-acquirer)' },
};

const cardDomestic = [
  { key: 'interchange', label: 'Interchange', party: 'issuer', pct: 0.011, note: 'Trả cho ngân hàng phát hành thẻ của khách.' },
  { key: 'scheme', label: 'Phí mạng thẻ', party: 'network', pct: 0.0012, note: 'Phí vận hành mạng Visa/Mastercard.' },
  { key: 'markup', label: 'Phí acquirer + PSP', party: 'acquirer', pct: 0.009, fixedVnd: 2000, note: 'Phần lãi của ngân hàng thanh toán và cổng thanh toán.' },
];

const cardInternational = [
  { key: 'interchange', label: 'Interchange', party: 'issuer', pct: 0.018, note: 'Thẻ phát hành ở nước ngoài thường có interchange cao hơn.' },
  {
    key: 'scheme',
    label: 'Phí mạng thẻ + phí xuyên biên giới',
    party: 'network',
    pct: 0.0075,
    note: 'Gồm phí mạng thẻ và phụ phí giao dịch quốc tế (cross-border assessment).',
  },
  { key: 'markup', label: 'Phí acquirer + PSP', party: 'acquirer', pct: 0.009, fixedVnd: 2000, note: 'Phần lãi của ngân hàng thanh toán và cổng thanh toán.' },
];

// PayPal ở Việt Nam chỉ xử lý theo đường quốc tế (không có giao dịch nội địa): tiền đi từ Việt Nam ra mạng PayPal và về lại
// shop qua quy đổi USD sang VND. Vì vậy PayPal luôn áp biểu phí giao dịch thương mại quốc tế, kể cả khi khách và shop
// cùng ở Việt Nam và hàng chỉ giao trong nước.
const paypalFee = [
  {
    key: 'paypal-fee',
    label: 'Phí giao dịch PayPal',
    party: 'paypal',
    pct: 0.044,
    fixedUsd: 0.3,
    note: '4,40% + 0,30 USD (quy đổi), theo trang phí PayPal Việt Nam.',
  },
];

export const FEE_SCHEDULES = {
  card: { domestic: cardDomestic, international: cardInternational, fxMarkupPct: 0.01 },
  // Ví Apple/Google Pay đi trên đường ray thẻ nên shop trả cùng biểu phí với thẻ.
  wallet: { domestic: cardDomestic, international: cardInternational, fxMarkupPct: 0.01 },
  // PayPal cộng một khoản trên tỷ giá gốc khi quy đổi ngoại tệ (số minh họa).
  paypal: { domestic: paypalFee, international: paypalFee, fxMarkupPct: 0.035, alwaysCrossBorder: true },
  vietqr: {
    domestic: [
      { key: 'napas', label: 'Phí chuyển mạch NAPAS', party: 'napas', pct: 0, fixedVnd: 1000, note: 'Phí cố định trên mỗi giao dịch (minh họa).' },
      { key: 'bank', label: 'Phí dịch vụ ngân hàng của cửa hàng', party: 'bank', pct: 0.003, note: 'Phí thu hộ của ngân hàng nhận tiền (minh họa).' },
    ],
    international: null, // VietQR demo chỉ dùng cho khách Việt Nam
    fxMarkupPct: 0,
  },
};
