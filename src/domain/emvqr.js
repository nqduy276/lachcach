// Tạo chuỗi QR theo chuẩn EMVCo (merchant-presented) mà VietQR sử dụng: dãy TLV (Tag-Length-Value)
// kết thúc bằng 4 ký tự CRC16. Dùng để minh họa "mã QR thực chất chứa gì".

export const tlv = (tag, value) => `${tag}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE: đa thức 0x1021, khởi tạo 0xFFFF. Phần đầu vào gồm cả "6304". */
export function crc16(text) {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * @param {{ amountVnd: number, orderRef: string, bankBin?: string, account?: string }} input
 * AID A000000727 là mã ứng dụng của NAPAS; QRIBFTTA = chuyển nhanh tới tài khoản.
 */
export function buildVietQr({ amountVnd, orderRef, bankBin = '970415', account = '0123456789' }) {
  const merchantAccount =
    tlv('00', 'A000000727') + tlv('01', tlv('00', bankBin) + tlv('01', account)) + tlv('02', 'QRIBFTTA');

  const body =
    tlv('00', '01') + // phiên bản payload
    tlv('01', '12') + // 12 = mã động (có số tiền cố định)
    tlv('38', merchantAccount) +
    tlv('53', '704') + // tiền tệ VND
    tlv('54', String(amountVnd)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', orderRef)) + // nội dung chuyển khoản
    '6304';
  return body + crc16(body);
}

/** Tách chuỗi QR thành các trường để hiển thị cho người học. */
export function parseTlv(text) {
  const fields = [];
  let i = 0;
  while (i + 4 <= text.length) {
    const tag = text.slice(i, i + 2);
    const length = Number(text.slice(i + 2, i + 4));
    fields.push({ tag, value: text.slice(i + 4, i + 4 + length) });
    i += 4 + length;
  }
  return fields;
}
