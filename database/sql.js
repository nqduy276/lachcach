// Hàm nhỏ dùng chung cho các kho truy vấn.

import { PAID_STATES } from '#shared/commerce/analytics.js';

export const nowIso = () => new Date().toISOString();
export const normEmail = (email) =>
  String(email ?? '')
    .trim()
    .toLowerCase();

/** Danh sách trạng thái đã thanh toán, viết sẵn để chèn vào mệnh đề IN (...) của câu lệnh SQL. */
export const PAID_LIST = [...PAID_STATES].map((s) => `'${s}'`).join(',');
