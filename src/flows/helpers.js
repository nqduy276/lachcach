// Tiện ích dùng chung cho các luồng thanh toán.
//
// Một "bước" (step) là một thông điệp giữa hai làn:
//   id        mã ổn định (dùng trong test và tài liệu)
//   phase     giai đoạn, khai báo trong `phases` của luồng
//   from, to  khóa làn gửi / nhận (from === to nghĩa là việc nội bộ của một bên)
//   kind      request (nét liền) | response (nét đứt) | redirect (khách bị chuyển trang) | internal
//   label     dòng chữ trên mũi tên
//   why       giải thích vì sao bước này tồn tại
//   payload   dữ liệu minh họa của thông điệp
//   event     sự kiện đổi trạng thái giao dịch (xem domain/payment.js)
//   tone      ok | bad | warn: màu nhấn
//   gate      bước cần khách tương tác trước khi đi tiếp (otp, paypal, biometric, scan)
//   terminal  luồng kết thúc sau bước này

import { formatMoney } from '../domain/money.js';

export const step = (id, phase, from, to, label, opts = {}) => ({
  id,
  phase,
  from,
  to,
  label,
  kind: from === to ? 'internal' : 'request',
  why: '',
  payload: {},
  ...opts,
});

export const vnd = (minor) => formatMoney(minor, 'VND');

export const feeOf = (ctx, key) => ctx.fees?.lines.find((l) => l.key === key)?.amountMinor ?? 0;

/** Mã tiền tệ dạng số theo ISO 4217 (dùng trong bản tin ISO 8583, trường DE49). */
export const CURRENCY_NUMERIC = { VND: '704', USD: '840', EUR: '978', JPY: '392' };

export const pad = (value, length) => String(value).padStart(length, '0');
