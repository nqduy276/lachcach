// Bán hàng qua mạng xã hội: trang chia sẻ có thẻ xem trước (Open Graph) cho Facebook và Zalo, đường dẫn giới thiệu bạn bè,
// và tệp danh mục sản phẩm (CSV, JSON) để nhập vào TikTok Shop, Facebook Shop.

import { productImage } from './seo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const vnd = (n) => `${Number(n).toLocaleString('vi-VN')} ₫`;
const cleanRef = (ref) => (/^LT-[A-Z0-9]{6}$/.test(String(ref ?? '')) ? ref : '');

/** Trang HTML tối giản cho trình thu thập của mạng xã hội; người thật được chuyển thẳng tới trang sản phẩm. */
export function sharePage({ product, origin, ref }) {
  const r = cleanRef(ref);
  const target = `${origin}/#/san-pham/${encodeURIComponent(product.id)}${r ? `?ref=${r}` : ''}`;
  const url = `${origin}/share/${encodeURIComponent(product.id)}${r ? `?ref=${r}` : ''}`;
  const title = `${product.name} · Lách Tách`;
  const desc = `${product.blurb ?? ''} ${product.spec ?? ''} Giá ${vnd(product.priceVnd)}. Cà phê rang xay, trà sao tay theo mẻ nhỏ, giao tươi trong 48 giờ.`
    .replace(/\s+/g, ' ')
    .trim();
  const image = productImage(product, origin);
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Lách Tách">
<meta property="og:locale" content="vi_VN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="product:price:amount" content="${esc(product.priceVnd)}">
<meta property="product:price:currency" content="VND">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<link rel="canonical" href="${esc(url)}">
</head>
<body>
<p>Đang mở <a href="${esc(target)}">${esc(product.name)}</a>…</p>
<script>location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')});</script>
</body>
</html>
`;
}

const csvCell = (v) =>
  `"${String(v ?? '')
    .replace(/"/g, '""')
    .replace(/\r?\n/g, ' ')}"`;

/** Danh mục theo định dạng nhập hàng loạt của Facebook Shop / TikTok Shop (cột chung: id, title, description, availability, price, link...). */
export function catalogCsv(products, origin) {
  const head = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'google_product_category'];
  const rows = products
    .filter((p) => p.active)
    .map((p) => [
      p.id,
      p.name,
      `${p.blurb ?? ''} ${p.spec ?? ''}`.trim(),
      (p.stock ?? 0) > 0 ? 'in stock' : 'out of stock',
      'new',
      `${p.priceVnd} VND`,
      `${origin}/share/${encodeURIComponent(p.id)}`,
      productImage(p, origin),
      'Lách Tách',
      p.category === 'tra'
        ? 'Food, Beverages & Tobacco > Beverages > Tea & Infusions'
        : p.category === 'ca-phe'
          ? 'Food, Beverages & Tobacco > Beverages > Coffee'
          : 'Home & Garden > Kitchen & Dining',
    ]);
  return `${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

export const catalogJson = (products, origin) => ({
  generatedAt: new Date().toISOString(),
  currency: 'VND',
  items: products
    .filter((p) => p.active)
    .map((p) => ({
      id: p.id,
      title: p.name,
      category: p.category,
      priceVnd: p.priceVnd,
      available: (p.stock ?? 0) > 0,
      link: `${origin}/share/${encodeURIComponent(p.id)}`,
      image: productImage(p, origin),
      description: p.blurb ?? '',
    })),
});
