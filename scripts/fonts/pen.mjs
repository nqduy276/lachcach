// "Bút bản rộng" cho phông chữ Lách Tách Display: mỗi nét là một đường gấp khúc (xương chữ), ngòi bút là một hình
// chữ nhật dẹt nghiêng 38 độ quét dọc theo đường đó. Phần quét của mỗi đoạn là bao lồi của hai vị trí ngòi bút,
// nên nét dọc dày, nét ngang mỏng và đầu nét luôn vát chéo như cắt bằng kéo. Các phần quét chồng lên nhau và
// được tô bằng quy tắc "nonzero" nên không cần gộp đường viền.
//
// Toạ độ chữ: y hướng lên, đơn vị 1/1000 em. Xương chữ nằm trong khung đã trừ nửa bề dày ngòi bút
// (xem `FRAME` bên dưới), nên đường viền cuối cùng chạm đúng đường cơ sở và chiều cao chữ.

export const PEN = { length: 104, thickness: 30, angle: 38 };

const rad = (d) => (d * Math.PI) / 180;
const NIB = (() => {
  const a = rad(PEN.angle);
  const u = [Math.cos(a), Math.sin(a)];
  const v = [-Math.sin(a), Math.cos(a)];
  const hl = PEN.length / 2;
  const ht = PEN.thickness / 2;
  return [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ].map(([i, j]) => [u[0] * hl * i + v[0] * ht * j, u[1] * hl * i + v[1] * ht * j]);
})();

/** Nửa kích thước ngòi bút theo hai trục: dùng để biết đường viền nở ra bao nhiêu quanh xương chữ. */
export const HALF = {
  x: Math.max(...NIB.map((p) => p[0])),
  y: Math.max(...NIB.map((p) => p[1])),
};

/** Khung xương chữ (y hướng lên). Đường viền = xương chữ nở ra HALF mỗi phía. */
export const FRAME = (() => {
  const base = Math.round(HALF.y);
  return {
    base, // xương chữ sát đường cơ sở
    x: base + 392, // chiều cao chữ thường (xương), đường viền cao 480
    cap: base + 612, // chữ hoa
    asc: base + 682, // nét sổ lên
    desc: base - 230, // nét sổ xuống
    mid: base + 196,
  };
})();

function cross(o, a, b) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Bao lồi (Andrew), trả về đa giác ngược chiều kim đồng hồ khi y hướng lên. */
function hull(points) {
  const pts = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-9) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-9) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Ngòi tròn (bát giác) cho dấu phụ, chấm và dấu câu: bề dày đều, không có nét đậm nhạt kiểu bút bản rộng. */
const roundNib = (r) => Array.from({ length: 8 }, (_, i) => [r * Math.cos(rad(22.5 + i * 45)), r * Math.sin(rad(22.5 + i * 45))]);

/** Một đoạn nét: ngòi bút ở hai đầu đoạn. Kết quả là đa giác lồi theo chiều kim đồng hồ (hợp lệ cho TrueType). */
export function segmentPolygon(p0, p1, k = 1, pen = 0) {
  const pts = [];
  const nib = pen ? roundNib(pen) : NIB.map((n) => [n[0] * k, n[1] * k]);
  for (const c of [p0, p1]) for (const n of nib) pts.push([c[0] + n[0], c[1] + n[1]]);
  return hull(pts).reverse();
}

/** Mọi đa giác của một danh sách nét (mỗi nét là mảng điểm [x, y]). Nét một điểm thành một "chấm" của ngòi bút. */
export function strokesToPolygons(strokes) {
  const out = [];
  for (const s of strokes) {
    const k = s.nib ?? 1;
    const pen = s.pen ?? 0; // bán kính ngòi tròn (nếu có)
    if (s.length === 1) out.push(segmentPolygon(s[0], s[0], k, pen));
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i][0] === s[i + 1][0] && s[i][1] === s[i + 1][1]) continue;
      out.push(segmentPolygon(s[i], s[i + 1], k, pen));
    }
  }
  return out;
}

export const bounds = (polys) => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of polys)
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return { x0, y0, x1, y1 };
};
