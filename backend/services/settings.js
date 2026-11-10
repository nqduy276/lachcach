// Thông tin và cấu hình cửa hàng do chủ cửa hàng nhập ở khu quản trị: thông tin pháp lý hiện ở chân trang và các trang chính sách,
// tài khoản ngân hàng nhận tiền chuyển khoản, và bật hoặc tắt từng cách thanh toán. Lưu trong bảng settings (mỗi khóa một dòng JSON).

import { settingRows, upsertSettings } from '#database/repositories/index.js';

import { HttpError } from '../http/core.js';

export const BANKS = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970443', name: 'SHB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970426', name: 'MSB' },
  { bin: '970431', name: 'Eximbank' },
  { bin: '970440', name: 'SeABank' },
  { bin: '970449', name: 'LPBank' },
  { bin: '970428', name: 'Nam A Bank' },
];

const text = (max) => (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const flag = (v) => v === true || v === 'true' || v === 1;
const link = (v) => {
  const s = text(300)(v);
  if (!s) return '';
  try {
    const u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
};
const digits = (min, max) => (v) => {
  const s = String(v ?? '').replace(/\D/g, '');
  if (s && (s.length < min || s.length > max)) throw new HttpError(400, 'invalid', `Cần ${min} đến ${max} chữ số`);
  return s;
};

/** khóa → [giá trị mặc định, hàm làm sạch]. Khóa không có ở đây bị bỏ qua. */
const FIELDS = {
  legalName: ['', text(120)],
  address: ['', text(240)],
  phone: ['', (v) => text(20)(v).replace(/[^\d+ ]/g, '')],
  email: ['', (v) => text(120)(v).toLowerCase()],
  taxId: ['', digits(10, 14)],
  businessLicense: ['', text(160)],
  hours: ['8:00 đến 21:00 hằng ngày', text(80)],
  zalo: ['', link],
  facebook: ['', link],
  instagram: ['', link],
  tiktok: ['', link],
  notifiedMoit: [false, flag],
  bankBin: ['', digits(6, 6)],
  accountNumber: ['', digits(6, 19)],
  accountName: ['', (v) => text(60)(v).toUpperCase()],
  codEnabled: [true, flag],
  codFeeVnd: [
    0,
    (v) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new HttpError(400, 'invalid', 'Phí thu hộ phải là số nguyên từ 0 đến 100.000');
      return n;
    },
  ],
  bankEnabled: [true, flag],
};

export const SETTINGS_DEFAULTS = Object.fromEntries(Object.entries(FIELDS).map(([k, [d]]) => [k, d]));

export function readSettings(db) {
  const settings = { ...SETTINGS_DEFAULTS };
  for (const row of settingRows(db)) {
    if (!(row.key in FIELDS)) continue;
    try {
      settings[row.key] = JSON.parse(row.value);
    } catch {
      // giá trị hỏng thì dùng mặc định
    }
  }
  return settings;
}

/** Ghi các khóa có trong `patch` (đã làm sạch). Trả về toàn bộ cài đặt sau khi ghi. */
export function writeSettings(db, patch) {
  const now = new Date().toISOString();
  const clean = {};
  for (const [key, value] of Object.entries(patch ?? {})) if (key in FIELDS) clean[key] = FIELDS[key][1](value);
  if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) throw new HttpError(400, 'invalid', 'Email cửa hàng không hợp lệ');
  upsertSettings(
    db,
    Object.entries(clean).map(([key, value]) => [key, JSON.stringify(value)]),
    now,
  );
  return readSettings(db);
}

export const bankName = (bin) => BANKS.find((b) => b.bin === bin)?.name ?? '';

/**
 * Cửa hàng đã đủ điều kiện bán thật chưa, và còn thiếu gì. Chuyển khoản chỉ được bật khi có đủ tài khoản nhận tiền;
 * không có cách thanh toán nào dùng được thì khách chưa đặt hàng được.
 */
/** Thông tin định danh tối thiểu phải công bố khi bán hàng qua mạng: tên chủ thể, địa chỉ, điện thoại, email. Thiếu thì chưa nhận đơn. */
export const identityComplete = (settings) => Boolean(settings.legalName && settings.address && settings.phone && settings.email);

export function setupIssues(settings) {
  const issues = [];
  const bankReady = settings.bankBin && settings.accountNumber && settings.accountName;
  if (!settings.legalName) issues.push('Chưa nhập tên pháp lý của cửa hàng hoặc chủ kinh doanh');
  if (!settings.address) issues.push('Chưa nhập địa chỉ kinh doanh');
  if (!settings.phone) issues.push('Chưa nhập số điện thoại liên hệ');
  if (!settings.email) issues.push('Chưa nhập email liên hệ');
  if (!settings.taxId && !settings.businessLicense) issues.push('Chưa nhập mã số thuế hoặc số giấy đăng ký kinh doanh');
  if (settings.bankEnabled && !bankReady) issues.push('Đã bật chuyển khoản nhưng chưa nhập đủ tài khoản ngân hàng nhận tiền');
  if (!settings.codEnabled && !(settings.bankEnabled && bankReady)) issues.push('Chưa có cách thanh toán nào dùng được');
  return issues;
}

/** Cách thanh toán khách thấy ở bước thanh toán của chế độ bán thật. */
export function livePaymentMethods(settings) {
  const methods = [];
  if (settings.bankEnabled && settings.bankBin && settings.accountNumber && settings.accountName) {
    methods.push({
      id: 'bank',
      name: 'Chuyển khoản ngân hàng',
      description: 'Quét mã VietQR hoặc chuyển khoản theo thông tin sau khi đặt hàng. Đơn được giữ hàng và xác nhận khi cửa hàng thấy tiền.',
      feeVnd: 0,
    });
  }
  if (settings.codEnabled) {
    methods.push({ id: 'cod', name: 'Thanh toán khi nhận hàng (COD)', description: 'Trả tiền mặt cho người giao hàng khi nhận.', feeVnd: settings.codFeeVnd });
  }
  return methods;
}

/** Phần cài đặt công khai: không có gì nhạy cảm (tài khoản nhận tiền vốn đã hiện cho khách khi chuyển khoản). */
export function publicStore({ config, settings, persistent }) {
  const { legalName, address, phone, email, taxId, businessLicense, hours, zalo, facebook, instagram, tiktok, notifiedMoit } = settings;
  const methods = config.live ? livePaymentMethods(settings) : [];
  const issues = config.live ? setupIssues(settings) : [];
  return {
    mode: config.mode,
    persistent,
    profile: { legalName, address, phone, email, taxId, businessLicense, hours, zalo, facebook, instagram, tiktok, notifiedMoit },
    payments: methods,
    bank: methods.some((m) => m.id === 'bank')
      ? { bin: settings.bankBin, bankName: bankName(settings.bankBin), accountNumber: settings.accountNumber, accountName: settings.accountName }
      : null,
    orderExpireHours: config.expireHours,
    ready: !config.live || (persistent && methods.length > 0 && identityComplete(settings)),
    issues,
  };
}
