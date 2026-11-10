// Kiểm tra dữ liệu sản phẩm do quản trị gửi lên: chỉ nhận các trường được phép, ảnh phải là ảnh đã tải lên hoặc ảnh đóng gói sẵn.

import { HttpError } from './core.js';
import { clean } from './validate.js';

// Chỉ nhận các trường này từ quản trị viên; các trường khác bị bỏ để không ghi dữ liệu tùy ý vào bản ghi sản phẩm.
const PRODUCT_FIELDS = ['name', 'short', 'spec', 'sku', 'priceVnd', 'costVnd', 'stock', 'active', 'featured', 'badge', 'art', 'origin', 'blurb', 'description'];
const pickProduct = (b) =>
  Object.fromEntries(
    PRODUCT_FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, typeof b[k] === 'string' ? clean(b[k], k === 'description' ? 1500 : 300) : b[k]]),
  );
// Ảnh: chỉ nhận ảnh đã tải lên ở /uploads hoặc ảnh đóng gói sẵn trong thư mục products; mỗi ảnh có thể kèm nguồn (tác giả, giấy phép).
const PHOTO_SRC = /^(\/uploads\/[a-f0-9]{16}|products\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp))$/;
const httpsLink = (v) => (/^https:\/\/[^\s]{1,300}$/.test(String(v ?? '')) ? String(v) : '');
const cleanPhotos = (list) =>
  Array.isArray(list)
    ? list
        .slice(0, 8)
        .filter((p) => PHOTO_SRC.test(String(p?.src ?? '')))
        .map((p) => ({
          src: p.src,
          alt: clean(p.alt, 160),
          ...(p.credit
            ? {
                credit: {
                  title: clean(p.credit.title, 120),
                  author: clean(p.credit.author, 80),
                  license: clean(p.credit.license, 40),
                  page: httpsLink(p.credit.page),
                },
              }
            : {}),
        }))
    : undefined;
export const productInput = (input, existing = {}) => {
  const b = pickProduct(input);
  const priceVnd = Number(b.priceVnd ?? existing.priceVnd);
  const costVnd = Number(b.costVnd ?? existing.costVnd);
  const stock = Number(b.stock ?? existing.stock ?? 0);
  if (![priceVnd, costVnd, stock].every((n) => Number.isInteger(n) && n >= 0))
    throw new HttpError(400, 'invalid', 'Giá, giá vốn và tồn kho phải là số nguyên không âm');
  const name = clean(b.name ?? existing.name, 120);
  if (!name) throw new HttpError(400, 'invalid', 'Thiếu tên sản phẩm');
  const photos = cleanPhotos(input.photos) ?? existing.photos;
  return {
    ...existing,
    ...b,
    ...(photos ? { photos } : {}),
    id: input.id ?? existing.id,
    category: input.category ?? existing.category,
    name,
    short: clean(b.short ?? existing.short ?? name, 120),
    spec: clean(b.spec ?? existing.spec ?? '', 120),
    priceVnd,
    costVnd,
    stock,
    active: b.active === undefined ? (existing.active ?? true) : Boolean(b.active),
  };
};
