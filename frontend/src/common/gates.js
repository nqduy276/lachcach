// Các cửa sổ "bên thứ ba" mà khách phải tự thao tác: OTP của ngân hàng, đăng nhập PayPal,
// Face ID trên điện thoại, quét QR bằng app ngân hàng. Mỗi cửa sổ hiện địa chỉ gốc của bên đó
// để thấy rõ đây KHÔNG phải trang của shop. Mỗi hàm trả về Promise<{ result, detail? }>.

import { hash32, mulberry32 } from '#shared/domain/ids.js';
import './gates.css';
import { h, svg } from './dom.js';

const CORRECT_OTP = '123456';
let active = null;

/** Đóng cửa sổ đang mở (khi người dùng bấm Làm lại). */
export function closeActiveGate() {
  active?.();
}

function ask({ title, origin, cancelResult, render }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'gate', 'aria-labelledby': 'gate-title' });
    let finished = false;

    const done = (result, detail) => {
      if (finished) return;
      finished = true;
      active = null;
      dialog.close();
      dialog.remove();
      resolve({ result, detail });
    };

    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      done(cancelResult);
    });
    dialog.append(
      h('header', { class: 'gate-bar' }, h('span', { class: 'gate-origin' }, origin)),
      h('h2', { class: 'gate-title', id: 'gate-title' }, title),
      render(done),
    );

    document.body.append(dialog);
    dialog.showModal();
    active = () => done(cancelResult);
    dialog.querySelector('input:not([disabled]), button.btn-primary')?.focus();
  });
}

// ── OTP 3-D Secure ────────────────────────────────────────────────
function otpGate(ctx, { hints = true } = {}) {
  return ask({
    title: 'Xác thực thanh toán',
    origin: 'acs.ngan-hang-phat-hanh.example (ngân hàng phát hành thẻ)',
    cancelResult: 'failed',
    render(done) {
      let attempts = 3;
      const resendNote = h('p', { class: 'muted small', 'aria-live': 'polite' });
      const error = h('p', { class: 'field-error', role: 'alert' });
      const input = h('input', { id: 'otp', inputMode: 'numeric', maxLength: 6, autocomplete: 'one-time-code', placeholder: '••••••' });
      const submit = () => {
        if (input.value === CORRECT_OTP) return done('passed');
        attempts -= 1;
        input.value = '';
        if (attempts <= 0) return done('failed');
        error.textContent = `Mã không đúng. Bạn còn ${attempts} lần thử.`;
        input.focus();
      };
      return h(
        'form',
        {
          class: 'gate-body',
          onSubmit: (e) => {
            e.preventDefault();
            submit();
          },
        },
        h('p', null, `Ngân hàng đã gửi mã 6 số tới số điện thoại ••• ••• 123 để xác nhận khoản ${ctx.amountText} cho Lách Tách.`),
        h('div', { class: 'field' }, h('label', { htmlFor: 'otp' }, 'Mã OTP'), input, error),
        hints
          ? h('p', { class: 'muted small' }, `Trong demo, nhập ${CORRECT_OTP} để thành công. Nhập sai ba lần để xem nhánh thất bại.`)
          : h(
              'div',
              { class: 'resend' },
              h(
                'button',
                { type: 'button', class: 'link-btn', onClick: () => (resendNote.textContent = `Đã gửi lại mã. (Bản demo: mã là ${CORRECT_OTP})`) },
                'Gửi lại mã',
              ),
              resendNote,
            ),
        h(
          'div',
          { class: 'gate-actions' },
          h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done('failed') }, 'Hủy'),
          h('button', { type: 'submit', class: 'btn btn-primary' }, 'Xác nhận'),
        ),
      );
    },
  });
}

// ── Đăng nhập PayPal ──────────────────────────────────────────────
const FUNDING = [
  { id: 'balance', label: 'Số dư PayPal', note: 'Ghi sổ nội bộ, không qua ngân hàng' },
  { id: 'bank', label: 'Tài khoản ngân hàng ••6789', note: 'PayPal rút tiền qua chuyển khoản' },
  { id: 'card', label: 'Thẻ Visa ••4242', note: 'PayPal tính tiền qua mạng thẻ' },
];

function paypalGate(ctx) {
  return ask({
    title: 'Thanh toán bằng PayPal',
    origin: 'paypal.com/checkoutnow',
    cancelResult: 'cancelled',
    render(done) {
      let funding = 'balance';
      return h(
        'form',
        {
          class: 'gate-body',
          onSubmit: (e) => {
            e.preventDefault();
            done('approved', { funding });
          },
        },
        h('p', null, `Lách Tách yêu cầu ${ctx.amountText}. Cửa hàng không nhìn thấy trang này, mật khẩu hay nguồn tiền của bạn.`),
        h(
          'div',
          { class: 'field' },
          h('label', { htmlFor: 'pp-email' }, 'Email'),
          h('input', { id: 'pp-email', value: 'khach.demo@example.com', readOnly: true }),
        ),
        h(
          'fieldset',
          { class: 'funding' },
          h('legend', null, 'Trả bằng'),
          FUNDING.map((f) =>
            h(
              'label',
              { class: 'funding-option' },
              h('input', { type: 'radio', name: 'funding', value: f.id, checked: f.id === funding, onChange: () => (funding = f.id) }),
              h('span', null, h('strong', null, f.label), h('small', null, f.note)),
            ),
          ),
        ),
        h(
          'div',
          { class: 'gate-actions' },
          h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done('cancelled') }, 'Hủy và quay lại cửa hàng'),
          h('button', { type: 'submit', class: 'btn btn-primary' }, 'Đồng ý và thanh toán'),
        ),
      );
    },
  });
}

// ── Face ID / vân tay ─────────────────────────────────────────────
function faceIcon() {
  const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  return svg(
    'svg',
    { viewBox: '0 0 80 80', width: 88, height: 88, 'aria-hidden': 'true', class: 'face-icon' },
    svg('path', { ...stroke, d: 'M8 26V16a8 8 0 0 1 8-8h10M54 8h10a8 8 0 0 1 8 8v10M72 54v10a8 8 0 0 1-8 8H54M26 72H16a8 8 0 0 1-8-8V54' }),
    svg('path', { ...stroke, d: 'M28 30v6M52 30v6M40 32v10h-4M30 52c6 6 14 6 20 0' }),
  );
}

function biometricGate(ctx) {
  return ask({
    title: 'Xác nhận thanh toán',
    origin: 'Điện thoại của bạn · bảng thanh toán của hệ điều hành',
    cancelResult: 'cancelled',
    render(done) {
      const status = h('p', { class: 'muted', role: 'status' }, 'Nhìn vào điện thoại để xác nhận.');
      const scan = h('button', { type: 'button', class: 'btn btn-primary' }, 'Quét khuôn mặt');
      scan.addEventListener('click', () => {
        scan.disabled = true;
        status.textContent = 'Đang quét…';
        setTimeout(() => done('passed'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900);
      });
      return h(
        'div',
        { class: 'gate-body gate-center' },
        faceIcon(),
        h('p', null, `Lách Tách · ${ctx.amountText}`),
        status,
        h('p', { class: 'muted small' }, 'Khuôn mặt chỉ được so khớp ngay trong điện thoại. Cửa hàng và ngân hàng không nhận được hình ảnh.'),
        h('div', { class: 'gate-actions' }, h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done('cancelled') }, 'Hủy'), scan),
      );
    },
  });
}

// ── Quét VietQR ───────────────────────────────────────────────────
/** Ma trận trông giống mã QR nhưng chỉ là họa tiết: CỐ Ý không quét được để không ai chuyển tiền nhầm. */
function pseudoQr(seed, size = 25) {
  const rnd = mulberry32(hash32(seed));
  const cells = [];
  const finder = (x, y) => (x < 8 && y < 8 ? [0, 0] : x >= size - 8 && y < 8 ? [size - 7, 0] : x < 8 && y >= size - 8 ? [0, size - 7] : null);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = finder(x, y);
      let on;
      if (f) {
        const dx = x - f[0];
        const dy = y - f[1];
        on = dx >= 0 && dx < 7 && dy >= 0 && dy < 7 && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
      } else on = rnd() > 0.52;
      if (on) cells.push(svg('rect', { x, y, width: 1, height: 1 }));
    }
  }
  return svg(
    'svg',
    { viewBox: `0 0 ${size} ${size}`, class: 'qr', role: 'img', 'aria-label': 'Mã QR minh họa, không quét được', 'shape-rendering': 'crispEdges' },
    ...cells,
  );
}

function scanGate(ctx) {
  return ask({
    title: 'Quét mã để thanh toán',
    origin: 'Trang thanh toán của Lách Tách',
    cancelResult: 'expired',
    render(done) {
      const body = h('div', { class: 'gate-body' });
      const showQr = () =>
        body.replaceChildren(
          h('div', { class: 'qr-wrap' }, pseudoQr(ctx.orderId)),
          h(
            'p',
            { class: 'gate-center' },
            h('strong', { class: 'num' }, ctx.settleText),
            h('br'),
            h('span', { class: 'muted small' }, `Nội dung chuyển khoản: ${ctx.orderId}. Mã có hiệu lực 15 phút.`),
          ),
          h('p', { class: 'muted small' }, 'Mã này chỉ để minh họa và không quét được bằng app thật.'),
          h(
            'div',
            { class: 'gate-actions' },
            h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done('expired') }, 'Để mã hết hạn'),
            h('button', { type: 'button', class: 'btn btn-primary', onClick: showPhone }, 'Quét bằng app ngân hàng'),
          ),
        );
      const showPhone = () =>
        body.replaceChildren(
          h(
            'div',
            { class: 'phone' },
            h('p', { class: 'muted small' }, 'App ngân hàng của khách'),
            h(
              'dl',
              { class: 'receipt-rows' },
              h('div', { class: 'receipt-row' }, h('dt', null, 'Người nhận'), h('dd', null, 'TƠ VÀ TRÀ CO LTD')),
              h('div', { class: 'receipt-row' }, h('dt', null, 'Số tiền'), h('dd', { class: 'num is-strong' }, ctx.settleText)),
              h('div', { class: 'receipt-row' }, h('dt', null, 'Nội dung'), h('dd', { class: 'num' }, ctx.orderId)),
            ),
          ),
          h('p', { class: 'muted small' }, 'Kiểm tra tên người nhận rồi xác nhận bằng PIN hoặc vân tay. Giao dịch chuyển khoản không hoàn tác được.'),
          h(
            'div',
            { class: 'gate-actions' },
            h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done('expired') }, 'Đóng app'),
            h('button', { type: 'button', class: 'btn btn-primary', onClick: () => done('paid') }, 'Xác nhận bằng vân tay'),
          ),
        );
      showQr();
      return body;
    },
  });
}

const GATES = { otp: otpGate, paypal: paypalGate, biometric: biometricGate, scan: scanGate };

/** `options.hints`: hiện gợi ý dành cho buổi demo (mã OTP đúng…). Cửa hàng tắt gợi ý khi Hậu trường đóng. */
export function openGate(step, ctx, options = {}) {
  const gate = GATES[step.gate];
  if (!gate) throw new Error(`Chưa có cửa sổ cho gate: ${step.gate}`);
  return gate(ctx, options);
}
