// Luồng PayPal Checkout (Orders API v2): mô hình ví trung gian.
// Điểm khác thẻ: PayPal giữ tài khoản của cả khách và shop nên ghi sổ nội bộ ngay lập tức;
// ngân hàng chỉ xuất hiện ở hai đầu: nguồn tiền của khách và khoản rút về ngân hàng của shop.

import { CURRENCIES, convert, formatMoney, toMajor } from '../domain/money.js';
import { lanes } from './actors.js';
import { feeOf, step, vnd } from './helpers.js';

const PHASES = [
  { id: 'prepare', title: 'Tạo đơn trên PayPal' },
  { id: 'approve', title: 'Khách phê duyệt' },
  { id: 'capture', title: 'Thu tiền (capture)' },
  { id: 'settle', title: 'Rút tiền về ngân hàng', trigger: 'Rút tiền về ngân hàng' },
];

const FUNDING_LABELS = { balance: 'PAYPAL_BALANCE', bank: 'BANK_ACCOUNT', card: 'CARD' };

export const paypalFlow = {
  id: 'paypal',
  title: 'Thanh toán bằng PayPal',
  phases: PHASES,
  lanes: (ctx) => lanes(['buyer', 'merchant', 'paypal', 'funding', 'bank'], ctx),

  build(ctx) {
    const { ids, amount, fees } = ctx;
    const funding = ctx.gateDetail?.funding ?? 'balance';
    const ppFeeInCurrency = convert(feeOf(ctx, 'paypal-fee'), 'VND', amount.currency);
    const s = [];

    s.push(
      step('create-order', 'prepare', 'buyer', 'merchant', 'Bấm "Thanh toán bằng PayPal"', {
        why: 'Website tạo đơn hàng của mình. Chưa có thông tin thanh toán nào được thu thập.',
        payload: { order_id: ctx.orderId, amount: ctx.amountText },
      }),
      step('pp-create-order', 'prepare', 'merchant', 'paypal', 'Tạo đơn trên PayPal (POST /v2/checkout/orders)', {
        event: 'create',
        why: 'Server của cửa hàng gọi API PayPal bằng Client ID và Secret (không bao giờ đặt ở trình duyệt). intent = CAPTURE nghĩa là thu tiền ngay sau khi khách đồng ý.',
        payload: {
          intent: 'CAPTURE',
          purchase_units: [
            { reference_id: ctx.orderId, amount: { currency_code: amount.currency, value: formatValue(ctx) } },
          ],
        },
      }),
      step('pp-order-created', 'prepare', 'paypal', 'merchant', 'Trả về order id và link phê duyệt', {
        kind: 'response',
        payload: {
          id: ids.paypalOrder,
          status: 'PAYER_ACTION_REQUIRED',
          links: [{ rel: 'payer-action', href: `https://www.paypal.com/checkoutnow?token=${ids.paypalOrder}` }],
        },
      }),
      step('pp-redirect', 'prepare', 'merchant', 'buyer', 'Mở cửa sổ PayPal cho khách', {
        kind: 'redirect',
        why: 'Khách rời website của cửa hàng để đăng nhập trên paypal.com. Mật khẩu và nguồn tiền chỉ nằm ở PayPal, cửa hàng không bao giờ thấy.',
        payload: { open: 'paypal.com/checkoutnow', mode: 'popup hoặc redirect' },
      }),
      step('pp-login', 'approve', 'buyer', 'paypal', 'Đăng nhập PayPal và chọn nguồn tiền', {
        kind: 'redirect',
        tone: 'warn',
        event: 'require_action',
        gate: 'paypal',
        why: 'PayPal xác thực khách bằng mật khẩu hoặc passkey, thêm 2FA nếu thấy bất thường. Khách chọn nguồn tiền: số dư PayPal, tài khoản ngân hàng hoặc thẻ đã lưu.',
        payload: { auth: 'password + 2FA', funding_options: ['PayPal balance', 'Bank account', 'Card'] },
      }),
    );
    if (ctx.gateResult === undefined) return s;

    if (ctx.gateResult === 'cancelled') {
      s.push(
        step('pp-cancel', 'approve', 'paypal', 'merchant', 'Khách hủy: quay về cancel_url', {
          kind: 'redirect',
          tone: 'bad',
          event: 'cancel',
          why: 'Khách đóng cửa sổ hoặc bấm "Hủy và quay lại cửa hàng". Đơn trên PayPal không có tiền nào di chuyển và sẽ tự hết hạn.',
          payload: { status: 'cancelled', redirect: 'cancel_url' },
        }),
        step('pp-cancel-buyer', 'approve', 'merchant', 'buyer', 'Báo: thanh toán đã hủy, giỏ hàng còn nguyên', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          payload: { message: 'Bạn đã hủy thanh toán PayPal.' },
        }),
      );
      return s;
    }

    s.push(
      step('pp-approved', 'approve', 'paypal', 'merchant', 'Quay về cửa hàng kèm token và PayerID', {
        kind: 'redirect',
        tone: 'ok',
        event: 'authorize',
        why: 'Khách đã đồng ý, đơn chuyển sang APPROVED. Quay về trang của cửa hàng chưa có nghĩa là có tiền: cửa hàng phải gọi capture.',
        payload: { token: ids.paypalOrder, PayerID: ids.payerId, status: 'APPROVED' },
      }),
      step('pp-capture', 'capture', 'merchant', 'paypal', 'Capture đơn (POST …/capture)', {
        event: 'capture',
        why: 'Đơn đã được phê duyệt mà không capture thì sẽ hết hạn và không thu được tiền. Capture là lệnh thu tiền thật.',
        payload: { endpoint: `/v2/checkout/orders/${ids.paypalOrder}/capture` },
      }),
      step('pp-debit', 'capture', 'paypal', 'funding', 'Trừ tiền từ nguồn tiền khách đã chọn', {
        why: 'Nếu nguồn tiền là số dư PayPal thì việc trừ tiền chỉ là ghi sổ nội bộ. Nếu là tài khoản ngân hàng hay thẻ, PayPal phải đi qua đường ray tương ứng (chuyển khoản hoặc mạng thẻ).',
        payload: { funding_source: FUNDING_LABELS[funding], amount: ctx.amountText },
      }),
      step('pp-debit-ok', 'capture', 'funding', 'paypal', 'Nguồn tiền xác nhận', { kind: 'response', payload: { result: 'ok' } }),
      step('pp-ledger', 'capture', 'paypal', 'paypal', 'Ghi sổ nội bộ: cộng số dư cho cửa hàng, trừ phí', {
        why: 'Đây là điểm cốt lõi của mô hình ví: khách và cửa hàng cùng có tài khoản trong sổ của PayPal, nên chuyển tiền giữa hai bên là một dòng ghi sổ, tức thì, không cần chờ ngân hàng.',
        payload: {
          gross: ctx.amountText,
          paypal_fee: formatMoney(ppFeeInCurrency, amount.currency),
          net_to_merchant_balance: formatMoney(amount.minor - ppFeeInCurrency, amount.currency),
        },
      }),
      step('pp-completed', 'capture', 'paypal', 'merchant', 'Trả về COMPLETED + webhook PAYMENT.CAPTURE.COMPLETED', {
        kind: 'response',
        tone: 'ok',
        why: 'Cửa hàng cũng nên kiểm tra chữ ký webhook trước khi tin vào nội dung.',
        payload: { id: ids.paymentId, status: 'COMPLETED', event_type: 'PAYMENT.CAPTURE.COMPLETED' },
      }),
      step('pp-success', 'capture', 'merchant', 'buyer', 'Hiện "Đặt hàng thành công"', {
        kind: 'response',
        tone: 'ok',
        payload: { order_id: ctx.orderId, status: 'paid' },
      }),
      step('pp-withdraw', 'settle', 'merchant', 'paypal', 'Cửa hàng yêu cầu rút tiền về ngân hàng', {
        why: 'Số tiền trong số dư PayPal chưa phải tiền trong ngân hàng. Cửa hàng rút thủ công hoặc đặt lịch rút tự động.',
        payload: { destination: 'Tài khoản ngân hàng VND của cửa hàng' },
      }),
    );

    if (ctx.needsFx) {
      s.push(
        step('pp-fx', 'settle', 'paypal', 'paypal', `Quy đổi ${amount.currency} sang VND`, {
          why: 'PayPal quy đổi ở khâu rút tiền và áp tỷ giá kém hơn tỷ giá gốc một khoản. Đây là khoản phí ẩn mà người bán hay bỏ sót khi so sánh phí.',
          payload: { from: ctx.amountText, to: vnd(ctx.settle.minor), markup_over_base_rate: vnd(feeOf(ctx, 'fx')) },
        }),
      );
    }

    s.push(
      step('pp-payout', 'settle', 'paypal', 'bank', 'Chuyển khoản tới ngân hàng của cửa hàng', {
        kind: 'response',
        payload: { amount: vnd(fees.netMinor), rail: 'chuyển khoản quốc tế / nội địa' },
      }),
      step('pp-credited', 'settle', 'bank', 'merchant', 'Ngân hàng ghi có vào tài khoản cửa hàng', {
        kind: 'response',
        tone: 'ok',
        event: 'settle',
        why: 'Đến đây tiền mới thật sự vào hệ thống ngân hàng. Tổng phí gồm phí giao dịch PayPal và phí quy đổi (nếu có).',
        payload: { gross: vnd(fees.grossMinor), fees: vnd(fees.totalFeeMinor), net: vnd(fees.netMinor) },
      }),
    );
    return s;
  },
};

function formatValue(ctx) {
  const { minor, currency } = ctx.amount;
  return toMajor(minor, currency).toFixed(CURRENCIES[currency].decimals);
}
