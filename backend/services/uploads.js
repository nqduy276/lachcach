// Ảnh sản phẩm do chủ cửa hàng tải lên: nhận ảnh dạng data URL (trình duyệt đã thu nhỏ), kiểm tra loại và dung lượng, lưu vào cơ sở
// dữ liệu và phát lại ở /uploads/<mã>. Chỉ nhận JPEG, PNG, WebP; kiểm cả dấu đầu tệp, không tin loại khai báo.

import { randomBytes } from 'node:crypto';

import { findUpload, insertUpload } from '#database/repositories/index.js';

import { HttpError } from '../http/core.js';

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const SIGNATURES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

export function saveUpload(db, dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
  if (!m) throw new HttpError(400, 'invalid', 'Chỉ nhận ảnh JPEG, PNG hoặc WebP');
  const data = Buffer.from(m[2], 'base64');
  if (data.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'too_large', 'Ảnh quá lớn (tối đa 3 MB)');
  if (data.length < 16 || !SIGNATURES[m[1]](data)) throw new HttpError(400, 'invalid', 'Tệp không phải ảnh hợp lệ');
  const id = randomBytes(8).toString('hex');
  insertUpload(db, { id, mime: m[1], data, createdAt: new Date().toISOString() });
  return { id, url: `/uploads/${id}` };
}

export const getUpload = (db, id) => findUpload(db, id);
