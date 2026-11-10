// Chủ đề nền theo từng mặt hàng. Khi rê chuột vào một sản phẩm (hoặc đang xem trang của nó), nền trang đổi màu
// theo món đó và có những hạt chuyển động đúng chất liệu: hạt cà phê rơi, lá trà bay, cánh sen, bọt hơi nước
// bay lên, bụi vàng của hộp quà… Khóa của bảng là mã hình minh họa (`product.art`).
//
//   wash     màu loang ra từ chỗ con trỏ (nhạt, để chữ vẫn đọc được)
//   colors   màu của các hạt
//   kinds    loại hạt (xem SYMBOLS trong backdrop.js)
//   motion   fall: rơi · rise: bay lên · drift: trôi ngang
//   count    số hạt trên màn hình rộng; size/opacity/speed là khoảng ngẫu nhiên [nhỏ, lớn]
//   extra    lớp trang trí thêm: ridge (núi), mist (sương), ripples (gợn nước), glow (ánh sáng), ribbons (dải ruy băng)

const T = (wash, colors, kinds, motion, count, size, extra = null, opacity = [0.38, 0.65], speed = [14, 24]) => ({
  wash,
  colors,
  kinds,
  motion,
  count,
  size,
  opacity,
  speed,
  extra,
});

export const THEMES = {
  'bag-robusta': T('#d3b48d', ['#5a3a28', '#3a281d', '#7a5238'], ['bean'], 'fall', 18, [25, 55], null, [0.38, 0.65], [14, 24]),
  'bag-arabica': T('#dcc59f', ['#a98b60', '#c8ab82', '#466741'], ['bean', 'leaf'], 'fall', 16, [22, 49]),
  'bag-blend': T('#e3b6a2', ['#82341f', '#a8472f', '#d49b35'], ['bean', 'spark'], 'fall', 16, [22, 50]),
  'drip-box': T('#bccaa9', ['#2f4a31', '#4a2f20', '#6f8f63'], ['bean', 'leaf'], 'fall', 16, [22, 48], 'mist'),
  'tin-tea': T('#aebf9f', ['#466741', '#6f8f63', '#2f4a31'], ['leaf'], 'fall', 18, [28, 60], 'mist', [0.38, 0.65], [12, 22]),
  'box-tea': T('#b6c6a8', ['#2f4a31', '#6f8f63', '#d49b35'], ['leaf', 'spark'], 'fall', 14, [22, 52], 'ridge'),
  'pouch-tea': T('#c4d2af', ['#466741', '#6f8f63', '#a9bc9a'], ['leaf'], 'fall', 18, [26, 56], 'mist', [0.38, 0.65], [12, 22]),
  'jar-lotus': T('#e8bfb2', ['#e3a08e', '#a8472f', '#6f8f63'], ['petal', 'ring'], 'fall', 16, [22, 50], 'ripples', [0.4, 0.68], [12, 22]),
  phin: T('#d6cab1', ['#8f8b80', '#a8472f', '#4a2f20'], ['bean', 'ring'], 'rise', 14, [20, 46], 'glow'),
  cups: T('#e6d3a4', ['#946519', '#4a2f20', '#6f8f63'], ['bean', 'leaf'], 'drift', 14, [22, 48], null, [0.36, 0.6], [16, 28]),
  teapot: T('#c6d4bc', ['#2f4a31', '#6f8f63', '#a9bc9a'], ['petal', 'ring'], 'rise', 14, [22, 52], 'ripples'),
  'gift-coffee': T('#e6bba6', ['#a8472f', '#d49b35', '#c8ab82'], ['spark', 'bean', 'ribbon'], 'rise', 16, [18, 60], 'ribbons', [0.4, 0.7], [16, 28]),
  'gift-tea': T('#b9cba8', ['#2f4a31', '#d49b35', '#6f8f63'], ['spark', 'leaf', 'ribbon'], 'rise', 16, [18, 60], 'ribbons', [0.4, 0.7], [16, 28]),
};

export const themeForArt = (art) => THEMES[art] ?? null;
