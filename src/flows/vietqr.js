// Luồng VietQR: "đẩy tiền" (push payment) qua chuyển khoản nhanh NAPAS 24/7.
// Không có mạng thẻ, không có pha ủy quyền, không có chargeback: khách chủ động chuyển tiền và tiền
// về tài khoản shop gần như tức thì.

import { buildVietQr } from '../domain/emvqr.js';
import { lanes } from './actors.js';
import { feeOf, step, vnd } from './helpers.js';

const PHASES = [
  { id: 'prepare', title: 'Tạo mã QR động' },
  { id: 'pay', title: 'Khách quét và chuyển tiền' },
  { id: 'settle', title: 'Bù trừ liên ngân hàng', trigger: 'Chạy bù trừ cuối ngày' },
];

export const vietqrFlow = {
  id: 'vietqr',
  title: 'Thanh toán bằng VietQR (chuyển khoản nhanh)',
  phases: PHASES,
  lanes: (ctx) => lanes(['buyer', 'merchant', 'merchantBank', 'napas', 'buyerBank'], ctx),

  build(ctx) {
    const { ids, fees } = ctx;
    const qr = buildVietQr({ amountVnd: ctx.settle.minor, orderRef: ctx.orderId });
    const s = [];

    s.push(
      step('create-order', 'prepare', 'buyer', 'merchant', 'Chọn thanh toán VietQR', {
        why: 'Khách chọn chuyển khoản. Cửa hàng cần một mã QR gắn với đúng số tiền và đúng mã đơn để tự động đối soát.',
        payload: { order_id: ctx.orderId, amount: ctx.settleText },
      }),
      step('qr-create', 'prepare', 'merchant', 'merchantBank', 'Xin mã QR động (số tiền + mã đơn)', {
        event: 'create',
        why: 'Mã QR động chứa sẵn số tiền và nội dung chuyển khoản, nên khách không gõ sai và cửa hàng biết khoản tiền nào ứng với đơn nào.',
        payload: { amount: ctx.settleText, order_ref: ctx.orderId, expires_in: '15 phút' },
      }),
      step('qr-issued', 'prepare', 'merchantBank', 'merchant', 'Trả về chuỗi QR theo chuẩn EMVCo', {
        kind: 'response',
        why: 'Mã QR chỉ là một chuỗi văn bản dạng TLV (Tag-Length-Value). AID A000000727 là mã của NAPAS, tag 38 chứa ngân hàng và tài khoản nhận, tag 54 là số tiền, tag 62 là nội dung, 4 ký tự cuối là CRC để phát hiện quét lỗi.',
        payload: { qr },
      }),
      step('qr-display', 'prepare', 'merchant', 'buyer', 'Hiển thị mã QR trên trang thanh toán', {
        kind: 'response',
        payload: { shown: 'QR + số tiền + đồng hồ đếm ngược' },
      }),
      step('qr-scan', 'pay', 'buyer', 'buyerBank', 'Quét mã bằng app ngân hàng của khách', {
        kind: 'redirect',
        tone: 'warn',
        event: 'require_action',
        gate: 'scan',
        why: 'Khách dùng app của bất kỳ ngân hàng nào tham gia NAPAS. Cửa hàng không cần biết khách dùng ngân hàng nào.',
        payload: { action: 'scan QR' },
      }),
    );
    if (ctx.gateResult === undefined) return s;

    if (ctx.gateResult === 'expired') {
      s.push(
        step('qr-expired', 'pay', 'merchantBank', 'merchant', 'Mã QR hết hạn, không có tiền về', {
          kind: 'response',
          tone: 'bad',
          event: 'cancel',
          why: 'Không ai chuyển tiền trong 15 phút nên mã hết hạn. Khác thẻ, ở đây không có khoản giữ chỗ nào cần nhả.',
          payload: { order_ref: ctx.orderId, status: 'expired' },
        }),
        step('qr-expired-buyer', 'pay', 'merchant', 'buyer', 'Báo: mã QR hết hạn, tạo mã mới', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          payload: { message: 'Mã QR đã hết hạn.' },
        }),
      );
      return s;
    }

    s.push(
      step('qr-confirm', 'pay', 'buyerBank', 'buyerBank', 'Đọc QR, hiện người nhận và số tiền, khách xác nhận', {
        why: 'App ngân hàng đọc chuỗi QR và hiển thị tên người nhận để khách kiểm tra. Khách xác nhận bằng PIN hoặc sinh trắc học: đây là bước xác thực mạnh của giao dịch.',
        payload: { payee: 'TƠ VÀ TRÀ CO LTD', amount: ctx.settleText, memo: ctx.orderId, auth: 'PIN / sinh trắc học' },
      }),
      step('qr-transfer', 'pay', 'buyerBank', 'napas', 'Lệnh chuyển nhanh 24/7 (NAPAS 247)', {
        why: 'Ngân hàng của khách ghi nợ tài khoản khách rồi gửi lệnh chuyển cho NAPAS, đơn vị chuyển mạch liên ngân hàng.',
        payload: { service: 'NAPAS 247', amount: ctx.settleText, beneficiary_bin: '970415', txn: ids.bankTxn },
      }),
      step('qr-route', 'pay', 'napas', 'merchantBank', 'Định tuyến tới ngân hàng thụ hưởng theo BIN trong QR', {
        payload: { beneficiary_bin: '970415', account: '••••8888' },
      }),
      step('qr-credit', 'pay', 'merchantBank', 'napas', 'Ghi có tài khoản cửa hàng, báo thành công', {
        kind: 'response',
        tone: 'ok',
        payload: { result: 'success', txn: ids.bankTxn },
      }),
      step('qr-result', 'pay', 'napas', 'buyerBank', 'Xác nhận thành công về ngân hàng của khách', {
        kind: 'response',
        tone: 'ok',
        payload: { result: 'success' },
      }),
      step('qr-notify', 'pay', 'merchantBank', 'merchant', 'Thông báo biến động: đã nhận đủ tiền cho mã đơn', {
        kind: 'response',
        tone: 'ok',
        event: 'capture',
        why: 'Tiền đã nằm trong tài khoản cửa hàng. Cửa hàng đối chiếu số tiền và nội dung chuyển khoản với mã đơn rồi xác nhận đơn. Giao dịch không hoàn tác được, vì vậy hoàn tiền là một khoản chuyển mới.',
        payload: { order_ref: ctx.orderId, amount: ctx.settleText, txn: ids.bankTxn },
      }),
      step('qr-success', 'pay', 'merchant', 'buyer', 'Hiện "Đặt hàng thành công"', {
        kind: 'response',
        tone: 'ok',
        payload: { order_id: ctx.orderId, status: 'paid' },
      }),
      step('qr-net-buyer', 'settle', 'napas', 'buyerBank', 'Gửi bảng bù trừ ròng cuối ngày', {
        kind: 'response',
        why: 'Khách và cửa hàng đã thấy tiền ngay, nhưng giữa các ngân hàng thì NAPAS gom mọi giao dịch trong ngày, bù trừ qua lại và chỉ chuyển phần chênh lệch (net).',
        payload: { netting: 'multilateral', position: 'phải trả ròng' },
      }),
      step('qr-net-merchant', 'settle', 'napas', 'merchantBank', 'Gửi bảng bù trừ ròng cuối ngày', {
        kind: 'response',
        payload: { netting: 'multilateral', position: 'được nhận ròng' },
      }),
      step('qr-settled', 'settle', 'merchantBank', 'merchant', 'Quyết toán xong, ngân hàng trừ phí dịch vụ', {
        kind: 'response',
        tone: 'ok',
        event: 'settle',
        why: 'Các ngân hàng quyết toán số dư ròng qua tài khoản ở Ngân hàng Nhà nước. Cửa hàng thấy phí dịch vụ được trừ vào sao kê.',
        payload: { gross: vnd(fees.grossMinor), fees: vnd(fees.totalFeeMinor), napas_fee: vnd(feeOf(ctx, 'napas')), net: vnd(fees.netMinor) },
      }),
    );
    return s;
  },
};
