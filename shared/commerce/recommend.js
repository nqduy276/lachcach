// Gợi ý sản phẩm theo gu. Không dùng mô hình học máy: mỗi sản phẩm có bốn điểm vị (1 đến 5) và khách nói gu của
// mình ở cùng bốn trục, điểm khớp là khoảng cách giữa hai bên. Cách tính đơn giản để giải thích được với khách:
// "vì bạn thích đậm nên món này hợp". Hàm thuần, có test.

import { axisLabel } from '../data/taste.js';

const AXES = ['body', 'edge', 'sweet', 'aroma'];

/** Câu giải thích khi một trục khớp: khách thích mức nào và sản phẩm có mức nào. */
const reasonFor = (axis, kind, want, have) => {
  const name = axisLabel(axis, kind).toLowerCase();
  const level = have >= 4 ? 'cao' : have <= 2 ? 'thấp' : 'vừa';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${level}, đúng gu bạn chọn`;
};

/**
 * @param {import('../data/catalog.js').Product[]} products
 * @param {{ kind?: 'ca-phe'|'tra', body?: number, edge?: number, sweet?: number, aroma?: number,
 *           brew?: string, maxPriceVnd?: number }} prefs  mỗi trục là 1 đến 5; trục bỏ trống thì không tính
 * @returns {{ product: import('../data/catalog.js').Product, score: number, reasons: string[] }[]}
 *   score từ 0 đến 100, sắp xếp từ khớp nhất; chỉ gồm món có thang vị (cà phê và trà).
 */
export function rankByTaste(products, prefs = {}) {
  const axes = AXES.filter((a) => prefs[a] != null);
  return products
    .filter((p) => p.profile && (!prefs.kind || p.category === prefs.kind) && (!prefs.maxPriceVnd || p.priceVnd <= prefs.maxPriceVnd) && (p.stock ?? 1) > 0)
    .map((product) => {
      const kind = product.category === 'tra' ? 'tra' : 'ca-phe';
      let sum = 0;
      const reasons = [];
      for (const axis of axes) {
        const gap = Math.abs(product.profile[axis] - prefs[axis]);
        sum += 4 - gap; // lệch 0 được 4 điểm, lệch 4 được 0 điểm
        if (gap === 0 || (gap === 1 && prefs[axis] !== 3)) reasons.push(reasonFor(axis, kind, prefs[axis], product.profile[axis]));
      }
      let score = axes.length ? (sum / (axes.length * 4)) * 100 : 50;
      if (prefs.brew && product.brew?.includes(prefs.brew)) {
        score = Math.min(100, score + 12);
        reasons.push('Hợp cách pha bạn dùng');
      }
      return { product, score: Math.round(score), reasons: reasons.slice(0, 3) };
    })
    .sort((a, b) => b.score - a.score || a.product.priceVnd - b.product.priceVnd);
}

/** Gợi ý mua kèm: món khác nhóm thường đi cùng (cà phê với phin, trà với ấm chén) và hộp quà chứa món đó. */
export function pairWith(product, products) {
  const wants =
    product.category === 'ca-phe'
      ? ['phin-inox', 'tach-gom-doi']
      : product.category === 'tra'
        ? ['bo-am-chen', 'tach-gom-doi']
        : product.category === 'dung-cu'
          ? ['ca-phe-phin-blend', 'tra-o-long']
          : ['ca-phe-robusta', 'tra-o-long'];
  const picks = wants.map((id) => products.find((p) => p.id === id)).filter((p) => p && p.id !== product.id);
  return picks.slice(0, 2);
}

/** Tên gọi thân thiện cho điểm khớp, dùng cạnh thanh phần trăm. */
export const matchLabel = (score) => (score >= 85 ? 'Rất hợp gu bạn' : score >= 70 ? 'Hợp gu bạn' : 'Đáng thử');
