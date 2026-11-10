// Luồng thẻ Visa / Mastercard: mô hình mạng thẻ với 3-D Secure 2.
// Hàm `build(ctx)` là hàm thuần: cùng ctx → cùng danh sách bước. Khi khách trả lời OTP, UI gọi lại build()
// với ctx.gateResult đã có để lấy phần còn lại của luồng.

import { RISK_ACTIONS } from '../domain/risk.js';
import { lanes } from './actors.js';
import { CURRENCY_NUMERIC, feeOf, pad, step, vnd } from './helpers.js';

const PHASES = [
  { id: 'prepare', title: 'Chuẩn bị và chống gian lận' },
  { id: 'authenticate', title: 'Xác thực 3-D Secure' },
  { id: 'authorize', title: 'Ủy quyền (authorization)' },
  { id: 'capture', title: 'Ghi nhận (capture)', trigger: 'Giao hàng và capture' },
  { id: 'settle', title: 'Clearing và settlement', trigger: 'Chạy quyết toán cuối ngày' },
];

export const cardFlow = {
  id: 'card',
  title: 'Thanh toán bằng thẻ Visa / Mastercard',
  phases: PHASES,
  lanes: (ctx) => lanes(['buyer', 'merchant', 'psp', 'acquirer', 'network', 'issuer'], ctx),

  build(ctx) {
    const { ids, risk, card, amount, network, behaviour, fees } = ctx;
    const s = [];

    // ── Chuẩn bị ──────────────────────────────────────────────
    s.push(
      step('create-order', 'prepare', 'buyer', 'merchant', 'Bấm "Thanh toán"', {
        why: 'Website tạo đơn hàng và xác định số tiền cần thu. Đến đây chưa có giao dịch thanh toán nào tồn tại.',
        payload: { order_id: ctx.orderId, amount: ctx.amountText, ship_to: ctx.country },
      }),
      step('send-card', 'prepare', 'buyer', 'psp', 'Gửi số thẻ thẳng tới PSP (khung nhúng)', {
        why: 'Ô nhập thẻ thực ra là iframe do PSP cung cấp. Số thẻ đi từ trình duyệt thẳng tới PSP nên server của cửa hàng không bao giờ chạm vào dữ liệu thẻ. Nhờ vậy cửa hàng giảm được phạm vi tuân thủ PCI DSS.',
        payload: { pan: card.masked, exp: '••/••', cvc: '•••' },
      }),
      step('tokenize', 'prepare', 'psp', 'merchant', 'Trả về token thay cho số thẻ', {
        kind: 'response',
        why: 'Token là mã tham chiếu vô nghĩa với người ngoài. Cửa hàng dùng token để yêu cầu thanh toán mà không cần biết số thẻ.',
        payload: { token: ids.token, brand: network.label, last4: card.last4, funding: 'credit' },
      }),
      step('create-payment', 'prepare', 'merchant', 'psp', 'Tạo thanh toán (token, số tiền, idempotency key)', {
        event: 'create',
        why: 'Idempotency key là mã duy nhất của đơn hàng. Nếu mạng lỗi và cửa hàng gửi lại, PSP nhận ra đây là cùng một yêu cầu và không trừ tiền hai lần. capture_method = manual nghĩa là chỉ ủy quyền trước, thu tiền sau khi giao hàng.',
        payload: {
          amount: amount.minor,
          currency: amount.currency,
          payment_method: ids.token,
          capture_method: 'manual',
          idempotency_key: `idem_${ctx.orderId}`,
        },
      }),
      step('risk-check', 'prepare', 'psp', 'psp', 'Chấm điểm rủi ro', {
        why: 'PSP cộng điểm từ các tín hiệu như nước phát hành thẻ, giá trị đơn và danh sách đen. Điểm quyết định ba hướng: xác thực ngầm, hỏi OTP hoặc chặn hẳn.',
        payload: {
          score: risk.score,
          decision: RISK_ACTIONS[risk.level],
          signals: risk.reasons.map((r) => `+${r.points} ${r.text}`),
        },
      }),
    );

    if (risk.level === 'high') {
      s.push(
        step('blocked', 'prepare', 'psp', 'merchant', 'Chặn giao dịch: rủi ro cao', {
          kind: 'response',
          tone: 'bad',
          event: 'fail',
          why: 'Bị chặn ngay tại PSP nên không có yêu cầu nào đi tới ngân hàng phát hành. Cửa hàng không mất phí ủy quyền và thẻ của khách không bị ghi nhận thêm một lần từ chối.',
          payload: { status: 'failed', code: 'fraud_blocked', risk_score: risk.score },
        }),
        step('blocked-notify', 'prepare', 'merchant', 'buyer', 'Báo lỗi: thanh toán không thể hoàn tất', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          why: 'Thông báo cho khách nên chung chung. Nói rõ "bị chặn vì nghi gian lận" sẽ giúp kẻ gian dò ra quy tắc.',
          payload: { message: 'Không thể hoàn tất thanh toán. Vui lòng thử phương thức khác.' },
        }),
      );
      return s;
    }

    // ── Xác thực 3-D Secure ───────────────────────────────────
    s.push(
      step('3ds-areq', 'authenticate', 'psp', 'network', 'Gửi yêu cầu xác thực 3-D Secure (AReq)', {
        why: 'PSP gửi cho Directory Server của mạng thẻ thông tin thiết bị, email, địa chỉ và số tiền. Directory Server định tuyến tới máy chủ xác thực (ACS) của đúng ngân hàng phát hành.',
        payload: {
          messageType: 'AReq',
          threeDSServerTransID: ids.transId,
          purchaseAmount: ctx.amountText,
          deviceChannel: 'browser',
          acctNumber: card.masked,
        },
      }),
      step('3ds-forward', 'authenticate', 'network', 'issuer', 'Chuyển tới ACS của ngân hàng phát hành', {
        why: 'Mạng thẻ nhìn vào BIN (6 số đầu của thẻ) để biết ngân hàng nào phát hành thẻ này.',
        payload: { bin: card.bin, acs: 'ACS của ngân hàng phát hành' },
      }),
    );

    if (risk.level === 'low') {
      s.push(
        step('3ds-frictionless', 'authenticate', 'issuer', 'psp', 'Xác thực ngầm thành công (ECI 05)', {
          kind: 'response',
          tone: 'ok',
          why: 'ACS tự đánh giá rủi ro từ dữ liệu thiết bị và lịch sử giao dịch rồi duyệt mà không hỏi khách. Kết quả gồm CAVV (bằng chứng đã xác thực) và ECI 05. Với giao dịch này, trách nhiệm về gian lận chuyển sang ngân hàng phát hành (liability shift).',
          payload: { transStatus: 'Y', eci: '05', authenticationValue: ids.cavv },
        }),
      );
    } else {
      s.push(
        step('3ds-challenge', 'authenticate', 'issuer', 'buyer', 'Yêu cầu thử thách: nhập OTP', {
          kind: 'redirect',
          tone: 'warn',
          event: 'require_action',
          gate: 'otp',
          why: 'ACS thấy giao dịch đáng ngờ nên yêu cầu khách chứng minh là chủ thẻ. Khung OTP do ngân hàng phát hành hiển thị, PSP và cửa hàng không thấy mã.',
          payload: { transStatus: 'C', challengeMethod: 'SMS OTP' },
        }),
      );
      if (ctx.gateResult === undefined) return s;

      s.push(
        step('3ds-otp', 'authenticate', 'buyer', 'issuer', 'Khách nhập OTP', {
          payload: { otp: '••••••', attempt: 1 },
          why: 'OTP đi thẳng từ trình duyệt của khách tới ACS của ngân hàng.',
        }),
      );
      if (ctx.gateResult === 'failed') {
        s.push(
          step('3ds-failed', 'authenticate', 'issuer', 'psp', 'Xác thực thất bại (transStatus N)', {
            kind: 'response',
            tone: 'bad',
            event: 'fail',
            why: 'Khách không chứng minh được là chủ thẻ. Giao dịch dừng ở đây: chưa có yêu cầu ủy quyền nào gửi tới ngân hàng nên không có khoản giữ chỗ hay phí nào phát sinh.',
            payload: { transStatus: 'N', transStatusReason: '01 (card authentication failed)' },
          }),
          step('3ds-failed-notify', 'authenticate', 'psp', 'merchant', 'Webhook: thanh toán thất bại (authentication_failed)', {
            kind: 'response',
            tone: 'bad',
            payload: { type: 'payment.failed', code: 'authentication_failed' },
          }),
          step('3ds-failed-buyer', 'authenticate', 'merchant', 'buyer', 'Báo lỗi xác thực, mời thử lại', {
            kind: 'response',
            tone: 'bad',
            terminal: true,
            payload: { message: 'Xác thực thẻ không thành công.' },
          }),
        );
        return s;
      }
      s.push(
        step('3ds-passed', 'authenticate', 'issuer', 'psp', 'Xác thực thành công (ECI 05 + CAVV)', {
          kind: 'response',
          tone: 'ok',
          why: 'CAVV là chữ ký mật mã của ngân hàng, chứng minh khách đã được xác thực. PSP sẽ gắn CAVV vào yêu cầu ủy quyền.',
          payload: { transStatus: 'Y', eci: '05', authenticationValue: ids.cavv },
        }),
      );
    }

    // ── Ủy quyền ───────────────────────────────────────────────
    s.push(
      step('auth-request', 'authorize', 'psp', 'acquirer', 'Yêu cầu ủy quyền kèm bằng chứng 3DS', {
        why: 'PSP chuyển yêu cầu cho ngân hàng thanh toán (acquirer), nơi cửa hàng mở tài khoản merchant. CAVV đi kèm để ngân hàng phát hành biết khách đã được xác thực.',
        payload: {
          merchant_id: 'MID_LACHTACH_01',
          mcc: '5499',
          amount: amount.minor,
          currency: amount.currency,
          eci: '05',
          cavv: ids.cavv,
        },
      }),
      step('auth-iso8583', 'authorize', 'acquirer', 'network', 'Bản tin ISO 8583 (MTI 0100)', {
        why: 'Mạng thẻ vẫn nói chuyện bằng chuẩn ISO 8583: mỗi trường dữ liệu là một "DE" (data element) có số hiệu cố định. MTI 0100 nghĩa là "yêu cầu ủy quyền".',
        payload: {
          MTI: '0100',
          'DE2 PAN': card.masked,
          'DE4 Amount': pad(amount.minor, 12),
          'DE11 STAN': ids.stan,
          'DE18 MCC': '5499',
          'DE49 Currency': CURRENCY_NUMERIC[amount.currency],
        },
      }),
      step('auth-route', 'authorize', 'network', 'issuer', 'Định tuyến theo BIN tới ngân hàng phát hành', {
        why: 'Mạng thẻ không giữ tiền của ai. Việc của mạng là định tuyến bản tin tới đúng ngân hàng phát hành và sau này tính toán bù trừ giữa các ngân hàng.',
        payload: { bin: card.bin, issuer_country: ctx.country },
      }),
      step('auth-decision', 'authorize', 'issuer', 'issuer', 'Kiểm tra thẻ, hạn mức và số dư', {
        why: 'Chỉ ngân hàng phát hành biết số dư và hạn mức của khách. Nếu đồng ý, họ tạo mã duyệt và giữ chỗ (hold) số tiền, nhưng chưa ghi nợ.',
        payload: {
          card_status: 'active',
          fraud_model: 'pass',
          available_balance: behaviour === 'insufficient_funds' ? 'không đủ' : 'đủ',
          action: behaviour === 'insufficient_funds' ? 'decline' : `approve + hold ${ctx.amountText}`,
        },
      }),
    );

    if (behaviour === 'insufficient_funds') {
      s.push(
        step('decline-issuer', 'authorize', 'issuer', 'network', 'Từ chối: DE39 = 51 (không đủ tiền)', {
          kind: 'response',
          tone: 'bad',
          why: 'DE39 là mã phản hồi. 00 là chấp thuận; 51 không đủ tiền; 05 từ chối chung; 54 thẻ hết hạn; 14 số thẻ sai; 91 ngân hàng không phản hồi.',
          payload: { MTI: '0110', DE39: '51', meaning: 'Insufficient funds' },
        }),
        step('decline-network', 'authorize', 'network', 'acquirer', 'Chuyển kết quả từ chối', {
          kind: 'response',
          tone: 'bad',
          payload: { MTI: '0110', DE39: '51' },
        }),
        step('decline-acquirer', 'authorize', 'acquirer', 'psp', 'Chuyển kết quả từ chối', {
          kind: 'response',
          tone: 'bad',
          payload: { MTI: '0110', DE39: '51' },
        }),
        step('decline-psp', 'authorize', 'psp', 'merchant', 'Webhook: thanh toán thất bại (card_declined)', {
          kind: 'response',
          tone: 'bad',
          event: 'fail',
          why: 'PSP dịch mã ngân hàng thành mã lỗi dễ đọc. Mã "không đủ tiền" là lỗi có thể thử lại bằng thẻ khác, khác với "thẻ bị đánh cắp" cần dừng hẳn.',
          payload: { type: 'payment.failed', code: 'card_declined', decline_code: 'insufficient_funds' },
        }),
        step('decline-buyer', 'authorize', 'merchant', 'buyer', 'Báo lỗi: không đủ số dư, mời dùng thẻ khác', {
          kind: 'response',
          tone: 'bad',
          terminal: true,
          payload: { message: 'Thẻ của bạn bị từ chối. Hãy thử thẻ khác.' },
        }),
      );
      return s;
    }

    s.push(
      step('approve-issuer', 'authorize', 'issuer', 'network', 'Chấp thuận: DE39 = 00 + mã duyệt', {
        kind: 'response',
        tone: 'ok',
        why: 'Mã duyệt (DE38) là bằng chứng ngân hàng đã đồng ý giữ chỗ tiền. Cửa hàng và PSP lưu lại để đối soát sau này.',
        payload: { MTI: '0110', DE38: ids.authCode, DE39: '00', meaning: 'Approved' },
      }),
      step('approve-network', 'authorize', 'network', 'acquirer', 'Chuyển kết quả chấp thuận', {
        kind: 'response',
        tone: 'ok',
        payload: { MTI: '0110', DE38: ids.authCode, DE39: '00' },
      }),
      step('approve-acquirer', 'authorize', 'acquirer', 'psp', 'Chuyển kết quả chấp thuận', {
        kind: 'response',
        tone: 'ok',
        payload: { approved: true, auth_code: ids.authCode, rrn: ids.rrn },
      }),
      step('approve-psp', 'authorize', 'psp', 'merchant', 'Webhook: payment.authorized', {
        kind: 'response',
        tone: 'ok',
        event: 'authorize',
        why: 'Webhook là cách PSP gọi ngược về server của cửa hàng. Cửa hàng nên dựa vào webhook đã ký số để xác nhận đơn, không dựa vào việc trình duyệt của khách quay về đúng trang.',
        payload: { type: 'payment.authorized', id: ids.paymentId, status: 'requires_capture', auth_code: ids.authCode },
      }),
      step('approve-buyer', 'authorize', 'merchant', 'buyer', 'Hiện "Đặt hàng thành công"', {
        kind: 'response',
        tone: 'ok',
        payload: { order_id: ctx.orderId, status: 'paid_pending_shipment' },
      }),

      // ── Capture ──────────────────────────────────────────────
      step('capture', 'capture', 'merchant', 'psp', 'Đã giao hàng: yêu cầu capture', {
        event: 'capture',
        why: 'Cửa hàng chỉ thu tiền khi đã giao hàng. Nếu hủy đơn, cửa hàng gọi "void" và khoản giữ chỗ được nhả ra. Khoản ủy quyền không giữ mãi được: thường hết hạn sau vài ngày đến khoảng một tuần, tùy mạng thẻ.',
        payload: { payment: ids.paymentId, amount_to_capture: amount.minor },
      }),
      step('batch', 'capture', 'psp', 'acquirer', 'Đưa vào lô thu tiền cuối ngày', {
        why: 'Capture không chuyển tiền ngay. Giao dịch chỉ được xếp vào lô (batch) để gửi đi clearing.',
        payload: { batch_id: ids.batchId, transactions: 1, total: ctx.amountText },
      }),

      // ── Clearing & settlement ─────────────────────────────────
      step('clearing', 'settle', 'acquirer', 'network', 'Clearing: gửi lô giao dịch đã capture', {
        why: 'Clearing là bước đối chiếu: acquirer báo cho mạng thẻ những giao dịch đã capture. Chưa có tiền nào di chuyển.',
        payload: { batch_id: ids.batchId, transactions: 1, gross: vnd(ctx.settle.minor) },
      }),
      step('interchange', 'settle', 'network', 'issuer', 'Clearing: chuyển giao dịch, tính interchange', {
        why: 'Interchange là phí ngân hàng phát hành giữ lại khỏi số tiền trả cho acquirer. Đây là khoản phí lớn nhất trong chuỗi, và là nguồn thu chính của ngân hàng phát hành thẻ.',
        payload: { interchange: vnd(feeOf(ctx, 'interchange')), scheme_fee: vnd(feeOf(ctx, 'scheme')) },
      }),
      step('settle-issuer', 'settle', 'issuer', 'network', 'Settlement: issuer trả tiền, đã trừ interchange', {
        kind: 'response',
        why: 'Đây mới là lúc tiền thật di chuyển: ngân hàng phát hành ghi nợ khách (khoản giữ chỗ trở thành khoản chi tiêu) và trả tiền qua mạng thẻ.',
        payload: { pays: vnd(ctx.settle.minor - feeOf(ctx, 'interchange')), less: 'interchange' },
      }),
      step('settle-network', 'settle', 'network', 'acquirer', 'Settlement: chuyển tiền, đã trừ phí mạng thẻ', {
        kind: 'response',
        payload: { pays: vnd(ctx.settle.minor - feeOf(ctx, 'interchange') - feeOf(ctx, 'scheme')), less: 'scheme fee' },
      }),
      step('settle-acquirer', 'settle', 'acquirer', 'psp', ctx.needsFx ? `Quy đổi ${amount.currency} sang VND, chuyển tiền cho PSP` : 'Chuyển tiền cho PSP', {
        kind: 'response',
        why: ctx.needsFx
          ? 'Khách trả bằng ngoại tệ nhưng cửa hàng nhận VND nên acquirer hoặc PSP quy đổi ở khâu này. Chênh lệch giữa tỷ giá họ áp dụng và tỷ giá gốc là một khoản phí ẩn.'
          : 'Cùng tiền tệ nên không phát sinh phí quy đổi.',
        payload: {
          pays: vnd(ctx.settle.minor - feeOf(ctx, 'interchange') - feeOf(ctx, 'scheme')),
          fx_markup: vnd(feeOf(ctx, 'fx')),
        },
      }),
      step('payout', 'settle', 'psp', 'merchant', 'Payout: tiền về tài khoản cửa hàng, đã trừ phí', {
        kind: 'response',
        tone: 'ok',
        event: 'settle',
        why: 'PSP giữ phần phí của mình và chuyển phần còn lại cho cửa hàng. Toàn bộ chuỗi từ capture đến payout thường mất 1 đến 3 ngày làm việc.',
        payload: { gross: vnd(fees.grossMinor), fees: vnd(fees.totalFeeMinor), net: vnd(fees.netMinor) },
      }),
    );

    return s;
  },
};
