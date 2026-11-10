// Trang sản phẩm và sơ đồ trang cho công cụ tìm kiếm. Cửa hàng chạy bằng định tuyến theo mã băm (#/) nên công cụ tìm kiếm không thấy từng
// sản phẩm; mỗi sản phẩm vì thế có thêm một địa chỉ thường /san-pham/<mã>: trang HTML có đủ tên, giá, mô tả, ảnh và dữ liệu có cấu trúc
// schema.org (Product, Offer, đánh giá) rồi chuyển người xem vào cửa hàng. Nội dung giống hệt nhau nên không phải che giấu gì.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const vnd = (n) => `${Number(n).toLocaleString('vi-VN')} ₫`;
const cleanRef = (ref) => (/^LT-[A-Z0-9]{6}$/.test(String(ref ?? '')) ? ref : '');

/** Địa chỉ tuyệt đối của ảnh đầu tiên của sản phẩm, hoặc ảnh thương hiệu nếu chưa có. */
export const productImage = (product, origin) => {
  const src = product.photos?.[0]?.src;
  return src ? `${origin}${src.startsWith('/') ? '' : '/'}${src.replace(/^\.\//, '')}` : `${origin}/brand/og-lach-tach.png`;
};

export function productPage({ product, origin, ref, settings, rating }) {
  const r = cleanRef(ref);
  const target = `${origin}/#/san-pham/${encodeURIComponent(product.id)}${r ? `?ref=${r}` : ''}`;
  const url = `${origin}/san-pham/${encodeURIComponent(product.id)}`;
  const store = settings.legalName || 'Lách Tách';
  const title = `${product.name} | Lách Tách`;
  const desc = `${product.blurb ?? ''} ${product.spec ?? ''} Giá ${vnd(product.priceVnd)}. Rang xay, sao tay theo mẻ nhỏ, giao toàn quốc.`
    .replace(/\s+/g, ' ')
    .trim();
  const image = productImage(product, origin);
  const inStock = (product.stock ?? 0) > 0;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku ?? product.id,
    description: product.description ?? product.blurb,
    image: product.photos?.length ? product.photos.map((p) => productImage({ photos: [p] }, origin)) : [image],
    brand: { '@type': 'Brand', name: 'Lách Tách' },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'VND',
      price: product.priceVnd,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: store },
    },
    ...(rating?.count ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: rating.avg, reviewCount: rating.count } } : {}),
  };
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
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
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;color:#2b1f17}img{max-width:100%;height:auto;border-radius:8px}</style>
</head>
<body>
<main>
<h1>${esc(product.name)}</h1>
<p>${esc(product.spec ?? '')}</p>
<img src="${esc(image)}" alt="${esc(product.name)}" width="640">
<p><strong>${esc(vnd(product.priceVnd))}</strong> · ${inStock ? 'Còn hàng' : 'Tạm hết hàng'}</p>
<p>${esc(product.description ?? product.blurb ?? '')}</p>
<p><a href="${esc(target)}">Xem và đặt mua tại cửa hàng Lách Tách</a></p>
</main>
<script>location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')});</script>
</body>
</html>
`;
}

export function sitemapXml({ products, origin }) {
  const urls = [`${origin}/`, ...products.filter((p) => p.active).map((p) => `${origin}/san-pham/${encodeURIComponent(p.id)}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export const robotsTxt = ({ origin }) => `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;
