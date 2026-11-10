// Từ vựng về vị và cách pha, dùng chung cho trang sản phẩm, bài trắc nghiệm chọn gu và trang quản trị.
// Khóa ở đây trùng với tên biểu tượng trong shop/icons.js để mỗi vị, mỗi cách pha có hình riêng.

/** Mùi vị: khóa → nhãn hiển thị. */
export const FLAVORS = {
  socola: 'Socola',
  'hat-de': 'Hạt dẻ',
  caramel: 'Caramel',
  cam: 'Cam quýt',
  hoa: 'Hoa trắng',
  mat: 'Mật ong',
  'trai-cay': 'Trái chín',
  khoi: 'Khói nhẹ',
  sua: 'Sữa',
  'la-tuoi': 'Lá tươi',
};

/** Cách pha: khóa → nhãn, công thức cơ bản và các loại sản phẩm hợp. */
export const BREWS = {
  phin: {
    label: 'Phin',
    for: 'ca-phe',
    ratio: '20 g cà phê, 150 ml nước',
    temp: '95 °C',
    time: '4 đến 5 phút',
    tip: 'Ủ 30 giây cho cà phê nở rồi mới rót đầy nước.',
  },
  pour: {
    label: 'Pha phễu',
    for: 'ca-phe',
    ratio: '15 g cà phê, 250 ml nước',
    temp: '92 đến 94 °C',
    time: '2 phút 30 giây',
    tip: 'Rót xoáy từ giữa ra ngoài, chia ba lần.',
  },
  lanh: {
    label: 'Ủ lạnh',
    for: 'ca-phe',
    ratio: '60 g cà phê, 600 ml nước lạnh',
    temp: 'Nước lạnh',
    time: '12 đến 16 giờ',
    tip: 'Ngâm trong tủ lạnh qua đêm rồi lọc bã.',
  },
  loc: { label: 'Túi lọc', for: 'ca-phe', ratio: '1 túi, 180 ml nước', temp: '92 °C', time: '3 phút', tip: 'Treo túi lên miệng cốc, rót nước làm hai lần.' },
  am: {
    label: 'Hãm ấm',
    for: 'tra',
    ratio: '5 g trà, 150 ml nước',
    temp: '85 đến 95 °C',
    time: '40 đến 60 giây',
    tip: 'Tráng trà bằng nước sôi rồi đổ đi. Mỗi lá trà hãm được 3 đến 5 lần.',
  },
};

/** Bốn trục đo gu. Trục thứ hai đổi tên theo loại: cà phê là độ chua, trà là độ chát. */
export const TASTE_AXES = [
  ['body', 'Độ đậm', 'Độ đậm'],
  ['edge', 'Độ chua', 'Độ chát'],
  ['sweet', 'Hậu ngọt', 'Hậu ngọt'],
  ['aroma', 'Độ thơm', 'Độ thơm'],
];

/** Tên trục theo loại sản phẩm (`ca-phe` dùng cột thứ hai, `tra` dùng cột thứ ba). */
export const axisLabel = (axis, kind) => {
  const row = TASTE_AXES.find(([k]) => k === axis);
  return row ? (kind === 'tra' ? row[2] : row[1]) : axis;
};

/** Mức rang cà phê, từ nhạt đến đậm. */
export const ROASTS = ['Rang nhạt', 'Rang nhạt vừa', 'Rang vừa', 'Rang đậm vừa', 'Rang đậm'];
