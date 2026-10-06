// Luồng Apple Pay / Google Pay: token hóa thẻ trên thiết bị.
// Sơ đồ rút gọn: làn "Cổng thanh toán" đóng cả vai trò acquirer để hình gọn hơn luồng thẻ.

import { lanes } from './actors.js';
import { feeOf, step, vnd } from './helpers.js';

const PHASES = [
  { id: 'provision', title: 'Đã làm từ trước: thêm thẻ vào ví' },
  { id: 'prepare', title: 'Mở bảng thanh toán' },
  { id: 'authenticate', title: 'Xác thực sinh trắc học' },
  { id: 'authorize', title: 'Ủy quyền bằng token' },
  { id: 'capture', title: 'Ghi nhận (capture)', trigger: 'Giao hàng và capture' },
  { id: 'settle', title: 'Clearing và settlement', trigger: 'Chạy quyết toán cuối ngày' },
];

export const walletFlow = {
  id: 'wallet',
  title: 'Thanh toán bằng Apple Pay / Google Pay',
  phases: PHASES,
  lanes: (ctx) => lanes(['buyer', 'wallet', 'merchant', 'psp', 'network', 'issuer'], ctx),

  build(ctx) {
    const { ids, card, network, amount, behaviour, fees } = ctx;
    const eci = network.id === 'mastercard' ? '02' : '05';
    const s = [];

    s.push(
      step('provision-request', 'provision', 'wallet', 'network', 'Xin cấp token cho thẻ (provisioning)', {
        why: 'Khi khách thêm thẻ vào ví, ví gửi thẻ tới dịch vụ token của mạng thẻ. Bước này diễn ra một lần từ trước, không xảy ra lúc thanh toán.',
        payload: { pan: card.masked, device: 'điện thoại của khách (Secure Element)' },
      }),
      step('provision-verify', 'provision', 'network', 'issuer', 'Ngân hàng xác minh khách và duyệt gắn thẻ', {
        why: 'Ngân hàng phát hành quyết định có cho gắn thẻ vào thiết bị này không, thường bằng OTP hoặc xác nhận trong app ngân hàng.',
        payload: { method: 'ID&V (Identification and Verification)', result: 'approved' },
      }),
      step('provision-token', 'provision', 'network', 'wallet', 'Cấp DPAN: số thẻ thay thế riêng cho thiết bị', {
        kind: 'response',
        why: 'DPAN (Device PAN) trông như số thẻ nhưng chỉ dùng được trên đúng thiết bị này, nên có bị lộ cũng không dùng được ở nơi khác. Số thẻ thật không nằm trong điện thoại.',
        payload: { dpan: `${ids.dpan.slice(0, 4)} •••• •••• ${ids.dpan.slice(-4)}`, token_reference: ids.token },
      }),
      step('tap', 'prepare', 'buyer', 'merchant', 'Bấm nút Apple Pay / Google Pay', {
        event: 'create',
        why: 'Website chỉ cần hiện nút của ví. Khách không phải gõ số thẻ hay địa chỉ: ví điền sẵn.',
        payload: { order_id: ctx.orderId, amount: ctx.amountText },
      }),
      step('payment-sheet', 'prepare', 'merchant', 'wallet', 'Mở bảng thanh toán của ví', {
        why: 'Website gọi Payment Request API của trình duyệt. Bảng thanh toán do hệ điều hành vẽ, không phải trang web, nên trang web không đọc được gì trong đó.',
        payload: { total: ctx.amountText, merchant: 'Lách Tách', supported_networks: ['visa', 'mastercard'] },
      }),
      step('biometric', 'authenticate', 'buyer', 'wallet', 'Xác nhận bằng Face ID hoặc vân tay', {
        kind: 'redirect',
        tone: 'warn',
        event: 'require_action',
        gate: 'biometric',
        why: 'Sinh trắc học được kiểm tra ngay trong điện thoại. Dữ liệu khuôn mặt hay vân tay không rời khỏi thiết bị, chỉ có kết quả "đúng chủ máy" được dùng để mở khóa Secure Element.',
        payload: { method: 'Face ID / Touch ID / vân tay' },
      }),
    );
    if (ctx.gateResult === undefined) return s;

    if (ctx.gateResult === 'cancelled') {
      s.push(
        step('sheet-cancelled', 'authenticate', 'wallet', 'merchant', 'Khách hủy trên bảng thanh toán', {
          kind: 'response',
          tone: 'bad',
          event: 'cancel',
          why: 'Hủy ở đây không tạo giao dịch nào gửi tới ngân hàng.',
          payload: { error: 'AbortError', message: 'The user aborted a payment request.' },
        }),
        step('sheet-cancelled-buyer', 'authenticate', 'merchant', 'buyer', 'Quay lại giỏ hàng', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          payload: { message: 'Bạn đã hủy thanh toán.' },
        }),
      );
      return s;
    }

    s.push(
      step('cryptogram', 'authenticate', 'wallet', 'wallet', 'Secure Element tạo cryptogram dùng một lần', {
        why: 'Cryptogram là chữ ký mật mã của chip trong điện thoại, gắn với số tiền và bộ đếm giao dịch. Kẻ gian chặn được gói này cũng không phát lại được vì mỗi cryptogram chỉ dùng một lần.',
        payload: { dpan: `${ids.dpan.slice(0, 4)} •••• •••• ${ids.dpan.slice(-4)}`, cryptogram: ids.cryptogram, eci },
      }),
      step('payment-token', 'authenticate', 'wallet', 'merchant', 'Trả về payment token (DPAN + cryptogram)', {
        kind: 'response',
        why: 'Trang web nhận một gói đã mã hóa, không phải số thẻ thật. Cửa hàng và PSP không bao giờ thấy thẻ của khách.',
        payload: { token_type: 'network token', dpan: '••••', cryptogram: '••••', eci },
      }),
      step('send-token', 'authenticate', 'merchant', 'psp', 'Gửi payment token tới PSP', {
        payload: { payment_method: 'wallet_token', amount: amount.minor, currency: amount.currency },
      }),
      step('auth-token', 'authorize', 'psp', 'network', 'Ủy quyền bằng DPAN + cryptogram (qua acquirer)', {
        why: 'Acquirer được gộp vào làn PSP cho gọn. Đường đi sau đó giống hệt thanh toán bằng thẻ.',
        payload: { MTI: '0100', 'DE2 PAN': 'DPAN', 'DE55 EMV data': 'cryptogram', eci },
      }),
      step('detokenize', 'authorize', 'network', 'network', 'Dịch vụ token đổi DPAN thành số thẻ thật', {
        why: 'Chỉ mạng thẻ (và ngân hàng phát hành) biết DPAN tương ứng với thẻ nào. Mạng thẻ cũng kiểm tra cryptogram có hợp lệ và DPAN có đúng thiết bị đã đăng ký không.',
        payload: { dpan: 'DPAN → PAN', pan: card.masked, cryptogram_valid: true },
      }),
      step('route-issuer', 'authorize', 'network', 'issuer', 'Chuyển số thẻ thật + cờ "đã xác thực sinh trắc học"', {
        why: 'Ngân hàng phát hành thấy giao dịch đã được xác thực mạnh bằng thiết bị nên thường duyệt dễ hơn giao dịch gõ tay số thẻ.',
        payload: { pan: card.masked, eci, cdcvm: 'device biometric verified' },
      }),
      step('issuer-check', 'authorize', 'issuer', 'issuer', 'Kiểm tra hạn mức và số dư', {
        payload: { available_balance: behaviour === 'insufficient_funds' ? 'không đủ' : 'đủ' },
      }),
    );

    if (behaviour === 'insufficient_funds') {
      s.push(
        step('decline-issuer', 'authorize', 'issuer', 'network', 'Từ chối: DE39 = 51 (không đủ tiền)', {
          kind: 'response',
          tone: 'bad',
          payload: { MTI: '0110', DE39: '51' },
        }),
        step('decline-network', 'authorize', 'network', 'psp', 'Chuyển kết quả từ chối', { kind: 'response', tone: 'bad', payload: { DE39: '51' } }),
        step('decline-psp', 'authorize', 'psp', 'merchant', 'Webhook: thanh toán thất bại (card_declined)', {
          kind: 'response',
          tone: 'bad',
          event: 'fail',
          payload: { type: 'payment.failed', decline_code: 'insufficient_funds' },
        }),
        step('decline-buyer', 'authorize', 'merchant', 'buyer', 'Báo lỗi: thẻ trong ví bị từ chối', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          payload: { message: 'Thẻ bị từ chối. Hãy chọn thẻ khác trong ví.' },
        }),
      );
      return s;
    }

    s.push(
      step('approve-issuer', 'authorize', 'issuer', 'network', 'Chấp thuận: DE39 = 00 + mã duyệt', {
        kind: 'response',
        tone: 'ok',
        payload: { MTI: '0110', DE38: ids.authCode, DE39: '00' },
      }),
      step('approve-network', 'authorize', 'network', 'psp', 'Chuyển kết quả chấp thuận', {
        kind: 'response',
        tone: 'ok',
        payload: { approved: true, auth_code: ids.authCode },
      }),
      step('approve-psp', 'authorize', 'psp', 'merchant', 'Webhook: payment.authorized', {
        kind: 'response',
        tone: 'ok',
        event: 'authorize',
        payload: { type: 'payment.authorized', id: ids.paymentId, auth_code: ids.authCode },
      }),
      step('approve-buyer', 'authorize', 'merchant', 'buyer', 'Hiện "Đặt hàng thành công"', {
        kind: 'response',
        tone: 'ok',
        payload: { order_id: ctx.orderId },
      }),
      step('capture', 'capture', 'merchant', 'psp', 'Đã giao hàng: yêu cầu capture', {
        event: 'capture',
        payload: { payment: ids.paymentId, amount_to_capture: amount.minor },
      }),
      step('clearing', 'settle', 'psp', 'network', 'Clearing: gửi lô giao dịch đã capture', {
        why: 'Từ đây mọi thứ giống thẻ: clearing, tính interchange, rồi settlement cuối ngày.',
        payload: { batch_id: ids.batchId, gross: vnd(ctx.settle.minor) },
      }),
      step('interchange', 'settle', 'network', 'issuer', 'Clearing: chuyển giao dịch, tính interchange', {
        payload: { interchange: vnd(feeOf(ctx, 'interchange')), scheme_fee: vnd(feeOf(ctx, 'scheme')) },
      }),
      step('settle-issuer', 'settle', 'issuer', 'network', 'Settlement: issuer trả tiền, đã trừ interchange', {
        kind: 'response',
        payload: { pays: vnd(ctx.settle.minor - feeOf(ctx, 'interchange')) },
      }),
      step('settle-network', 'settle', 'network', 'psp', 'Settlement: chuyển tiền, đã trừ phí mạng thẻ', {
        kind: 'response',
        payload: { pays: vnd(ctx.settle.minor - feeOf(ctx, 'interchange') - feeOf(ctx, 'scheme')) },
      }),
      step('payout', 'settle', 'psp', 'merchant', 'Payout: tiền về tài khoản cửa hàng, đã trừ phí', {
        kind: 'response',
        tone: 'ok',
        event: 'settle',
        why: 'Ví không thêm phí cho cửa hàng: Apple Pay và Google Pay đi trên đường ray thẻ. Khoản phí họ thu (nếu có) nằm ở phía ngân hàng phát hành.',
        payload: { gross: vnd(fees.grossMinor), fees: vnd(fees.totalFeeMinor), net: vnd(fees.netMinor) },
      }),
    );
    return s;
  },
};
