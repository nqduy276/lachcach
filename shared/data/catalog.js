// Cửa hàng demo "Lách Tách": cà phê rang xay và trà sao tay theo mẻ nhỏ, kèm dụng cụ pha và hộp quà.
// Shop đặt tại Việt Nam, bán và giao hàng trong nước Việt Nam.
// Giá niêm yết và thanh toán bằng VND; riêng PayPal tính bằng USD (đường thanh toán quốc tế).
// Dùng chung cho cửa hàng (frontend/src/shop) và trang Cách hoạt động (frontend/src/explainer).
//
// Thông tin sản phẩm (vùng trồng, độ cao, hương vị) và giá vốn `costVnd` là nội dung minh họa cho đồ án,
// không phải hồ sơ nhà cung cấp thật. Giá vốn gồm nguyên liệu, công rang hoặc sao, bao bì; chưa gồm giao hàng và phí thanh toán.

export const STORE = {
  name: 'Lách Tách',
  country: 'VN',
  settlementCurrency: 'VND',
  tagline: 'Cà phê rang xay, trà sao tay, theo mẻ nhỏ',
  /** Mô tả ngắn dùng ở tiêu đề trang, chân trang và thẻ meta. */
  pitch: 'Cà phê rang xay và trà sao tay đặc sản Việt Nam, làm theo mẻ nhỏ, in ngày trên từng gói, giao tươi trong 48 giờ.',
  /** Thời gian từ lúc rang xong đến lúc giao cho đơn vị vận chuyển. */
  freshHours: 48,
};

/** `color` là màu chấm và đường nhấn của nhóm, `tint` là màu mảng nền sau hình sản phẩm (cùng bảng màu tem giấy, xem shop/styles/tokens.css). */
export const CATEGORIES = [
  {
    id: 'ca-phe',
    name: 'Cà phê',
    color: '#82341f',
    tint: '#e8d6b4',
    blurb: 'Robusta và Arabica từ Tây Nguyên và Đà Lạt, rang mộc theo mẻ nhỏ, không tẩm hương liệu.',
  },
  {
    id: 'tra',
    name: 'Trà',
    color: '#466741',
    tint: '#d8dec4',
    blurb: 'Lá trà hái tay từ vùng núi cao, sao và ướp theo cách cũ, đóng gói kín ngay sau khi sao.',
  },
  {
    id: 'dung-cu',
    name: 'Dụng cụ pha',
    color: '#6a665c',
    tint: '#e3ded0',
    blurb: 'Phin, ấm và tách vừa đủ để pha ngon tại nhà, chọn hợp với cà phê và trà của Lách Tách.',
  },
  {
    id: 'qua',
    name: 'Hộp quà',
    color: '#a8472f',
    tint: '#efd3c3',
    blurb: 'Bộ quà ghép sẵn: cà phê với phin, trà với tách. Có thiệp viết tay và gói chống vỡ.',
  },
];

/**
 * @typedef {{ body: number, edge: number, sweet: number, aroma: number }} TasteProfile  // mỗi trục 1 đến 5
 * `spec` là quy cách ngắn hiện cạnh tên (khối lượng, mức rang hoặc số món).
 * @typedef {{ id: string, name: string, short: string, category: string, priceVnd: number, art: string,
 *   spec: string, costVnd: number, origin: string, blurb: string, description: string, details: [string, string][],
 *   variant?: { label: string, options: string[] }, badge?: string, featured?: boolean,
 *   altitude?: string, process?: string, roast?: number, profile?: TasteProfile, notes?: string[], brew?: string[],
 *   stock: number, active: boolean }} Product
 */

/** @type {Product[]} */
export const PRODUCTS = [
  {
    id: 'ca-phe-robusta',
    name: 'Robusta Buôn Ma Thuột',
    short: 'Robusta Buôn Ma Thuột',
    spec: '500 g · rang đậm',
    category: 'ca-phe',
    priceVnd: 185000,
    costVnd: 98000,
    art: 'bag-robusta',
    sku: 'LT-CF-001',
    photos: [
      {
        src: 'products/ca-phe-robusta-1.jpg',
        alt: 'Hạt cà phê rang đậm bóng nhìn gần',
        credit: {
          author: '大澤一志',
          license: 'CC0 1.0',
          page: 'https://wordpress.org/photos/photo/766958710a/',
        },
      },
      {
        src: 'products/ca-phe-robusta-2.jpg',
        alt: 'Hạt cà phê rang đựng trong bát trắng',
        credit: {
          author: 'WordRidden',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/97844767@N00/8277518057',
        },
      },
    ],
    origin: 'Buôn Ma Thuột, Đắk Lắk',
    altitude: '500 đến 600 m',
    process: 'Phơi nguyên quả',
    roast: 4,
    profile: { body: 5, edge: 1, sweet: 3, aroma: 3 },
    notes: ['socola', 'hat-de', 'caramel'],
    brew: ['phin', 'lanh'],
    blurb: 'Đậm, đắng, hậu ngọt. Hợp pha phin với sữa đặc.',
    description:
      'Robusta trồng ở độ cao trên 500 mét, rang mộc ở mức đậm vừa để giữ vị đắng sâu và hậu ngọt kiểu cacao. Không tẩm bơ, không hương liệu: chỉ cà phê và lửa. Mỗi túi được rang theo mẻ nhỏ và đóng gói trong tuần giao đi.',
    details: [
      ['Khối lượng', '500 g'],
      ['Bảo quản', 'Nơi khô mát, dùng ngon nhất trong 3 tháng sau ngày rang'],
    ],
    variant: { label: 'Dạng', options: ['Hạt nguyên', 'Xay pha phin', 'Xay pha máy'] },
    badge: 'Bán chạy',
    featured: true,
    stock: 120,
    active: true,
  },
  {
    id: 'ca-phe-arabica',
    name: 'Arabica Cầu Đất',
    short: 'Arabica Cầu Đất',
    spec: '250 g · rang vừa',
    category: 'ca-phe',
    priceVnd: 165000,
    costVnd: 92000,
    art: 'bag-arabica',
    sku: 'LT-CF-002',
    photos: [
      {
        src: 'products/ca-phe-arabica-1.jpg',
        alt: 'Hạt cà phê rang vừa rải trên mặt bàn, cạnh túi giấy',
        credit: {
          author: 'Shusei Toda',
          license: 'CC0 1.0',
          page: 'https://wordpress.org/photos/photo/203627f31f/',
        },
      },
      {
        src: 'products/ca-phe-arabica-2.jpg',
        alt: 'Hạt cà phê rang vừa màu hổ phách nhìn gần',
        credit: {
          author: 'AndreasPoike',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/88798523@N02/14562943389',
        },
      },
    ],
    origin: 'Cầu Đất, Đà Lạt',
    altitude: '1.500 m',
    process: 'Sơ chế ướt',
    roast: 2,
    profile: { body: 3, edge: 4, sweet: 3, aroma: 5 },
    notes: ['hoa', 'cam', 'caramel'],
    brew: ['pour', 'phin'],
    blurb: 'Chua thanh, thơm hoa và trái chín. Hợp pha thủ công.',
    description:
      'Arabica hái chín tay ở vùng cao Cầu Đất, rang nhạt vừa để giữ độ chua thanh và hương hoa. Hợp với pha phễu hoặc phin chậm, uống không đường để thấy hết tầng hương.',
    details: [
      ['Khối lượng', '250 g'],
      ['Bảo quản', 'Nơi khô mát, dùng ngon nhất trong 3 tháng sau ngày rang'],
    ],
    variant: { label: 'Dạng', options: ['Hạt nguyên', 'Xay pha phin', 'Xay pha máy'] },
    featured: true,
    stock: 80,
    active: true,
  },
  {
    id: 'ca-phe-phin-blend',
    name: 'Phin Sài Gòn',
    short: 'Phin Sài Gòn',
    spec: '500 g · phối 7 Robusta, 3 Arabica',
    category: 'ca-phe',
    priceVnd: 175000,
    costVnd: 90000,
    art: 'bag-blend',
    sku: 'LT-CF-003',
    photos: [
      {
        src: 'products/ca-phe-phin-blend-1.jpg',
        alt: 'Xúc cà phê xay vào phin pha cà phê Việt',
        credit: {
          author: 'HungryHuy',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/142284085@N06/47693228382',
        },
      },
      {
        src: 'products/ca-phe-phin-blend-2.jpg',
        alt: 'Vài hạt cà phê rang đậm trên nền trắng',
        credit: {
          author: 'jasleen_kaur',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/25384802@N08/4628463368',
        },
      },
    ],
    origin: 'Lâm Đồng và Đắk Lắk',
    altitude: '500 đến 1.500 m',
    process: 'Phối hai vùng',
    roast: 3,
    profile: { body: 4, edge: 2, sweet: 4, aroma: 4 },
    notes: ['caramel', 'socola', 'mat'],
    brew: ['phin', 'lanh'],
    blurb: 'Phối bảy phần Robusta, ba phần Arabica. Đậm mà không gắt.',
    description:
      'Công thức quen thuộc của quán cà phê vỉa hè: bảy phần Robusta cho độ đậm, ba phần Arabica cho hương và độ ngọt hậu. Rang vừa, pha phin uống đen hay thêm sữa đều tròn vị.',
    details: [
      ['Khối lượng', '500 g'],
      ['Bảo quản', 'Nơi khô mát, dùng ngon nhất trong 3 tháng sau ngày rang'],
    ],
    variant: { label: 'Dạng', options: ['Hạt nguyên', 'Xay pha phin'] },
    stock: 100,
    active: true,
  },
  {
    id: 'ca-phe-tui-loc',
    name: 'Túi lọc Cầu Đất',
    short: 'Túi lọc Cầu Đất',
    spec: 'Hộp 10 túi',
    category: 'ca-phe',
    priceVnd: 119000,
    costVnd: 62000,
    art: 'drip-box',
    sku: 'LT-CF-004',
    photos: [
      {
        src: 'products/ca-phe-tui-loc-1.jpg',
        alt: 'Tách cà phê đen nhìn từ trên xuống',
        credit: {
          author: 'infomatique',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/80824546@N00/19024706666',
        },
      },
      {
        src: 'products/ca-phe-tui-loc-2.jpg',
        alt: 'Hai tách cà phê nóng đặt cạnh nhau',
        credit: {
          author: 'mckaysavage',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/56796376@N00/8797555169',
        },
      },
    ],
    origin: 'Cầu Đất, Đà Lạt',
    altitude: '1.500 m',
    process: 'Sơ chế ướt',
    roast: 3,
    profile: { body: 3, edge: 3, sweet: 3, aroma: 4 },
    notes: ['cam', 'caramel'],
    brew: ['loc'],
    blurb: 'Treo lên cốc, rót nước, đợi ba phút. Không cần dụng cụ.',
    description:
      'Mười túi lọc, mỗi túi chứa 10 g Arabica Cầu Đất xay vừa, đóng kín bằng khí trơ. Dành cho buổi sáng vội, bàn làm việc hay chuyến đi xa: chỉ cần cốc và nước nóng.',
    details: [
      ['Quy cách', '10 túi x 10 g'],
      ['Bảo quản', 'Nơi khô mát, dùng trong 6 tháng sau ngày rang'],
    ],
    badge: 'Mới',
    stock: 150,
    active: true,
  },
  {
    id: 'tra-o-long',
    name: 'Ô long Mộc Châu',
    short: 'Ô long Mộc Châu',
    spec: '100 g',
    category: 'tra',
    priceVnd: 145000,
    costVnd: 70000,
    art: 'tin-tea',
    sku: 'LT-TR-001',
    photos: [
      {
        src: 'products/tra-o-long-1.jpg',
        alt: 'Lá trà ô long khô trong chén, bên cạnh nắp chén sứ',
        credit: {
          author: 'Anita Venanzi',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/82689255@N08/33946340663',
        },
      },
      {
        src: 'products/tra-o-long-2.jpg',
        alt: 'Chén trà vàng nhạt và lá trà nở trong chén lọc',
        credit: {
          author: 'joebeone',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/71753172@N00/7096251311',
        },
      },
    ],
    origin: 'Mộc Châu, Sơn La',
    altitude: '1.050 m',
    process: 'Bán lên men, sao lửa nhẹ',
    profile: { body: 2, edge: 1, sweet: 4, aroma: 5 },
    notes: ['sua', 'hoa', 'mat'],
    brew: ['am'],
    blurb: 'Hương sữa nhẹ, vị ngọt hậu, đóng hộp thiếc kín.',
    description:
      'Lá ô long cuộn tròn, sao lửa nhẹ. Nước trà vàng sáng, thơm hương sữa và hoa lài, hậu ngọt kéo dài. Một hộp pha được khoảng 25 ấm nhỏ, mỗi lá trà pha được nhiều lần.',
    details: [
      ['Khối lượng', '100 g (khoảng 25 ấm nhỏ)'],
      ['Đóng gói', 'Hộp thiếc có nắp kín'],
      ['Bảo quản', 'Tránh ẩm và ánh nắng'],
    ],
    featured: true,
    stock: 90,
    active: true,
  },
  {
    id: 'tra-shan-tuyet',
    name: 'Shan tuyết Hà Giang',
    short: 'Shan tuyết Hà Giang',
    spec: '200 g · cây cổ thụ',
    category: 'tra',
    priceVnd: 390000,
    costVnd: 205000,
    art: 'box-tea',
    sku: 'LT-TR-002',
    photos: [
      {
        src: 'products/tra-shan-tuyet-1.jpg',
        alt: 'Búp trà khô trong rây lọc inox bên bát sứ',
        credit: {
          author: 'aemilianius',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/63887191@N06/6184002262',
        },
      },
    ],
    origin: 'Hoàng Su Phì, Hà Giang',
    altitude: '1.200 đến 1.600 m',
    process: 'Sao thủ công trên chảo gang',
    profile: { body: 3, edge: 3, sweet: 5, aroma: 4 },
    notes: ['mat', 'la-tuoi', 'khoi'],
    brew: ['am'],
    blurb: 'Lá phủ lông tơ trắng, nước vàng sáng, hậu ngọt sâu.',
    description:
      'Hái từ những cây shan tuyết cổ thụ vùng cao. Búp trà phủ lông tơ trắng, sao thủ công trên chảo gang. Nước trà vàng sáng, vị chát nhẹ chuyển ngọt, rất hợp làm quà trong hộp giấy thủ công có dây lụa.',
    details: [
      ['Khối lượng', '200 g'],
      ['Đóng gói', 'Hộp giấy thủ công, dây lụa'],
      ['Bảo quản', 'Tránh ẩm và ánh nắng'],
    ],
    badge: 'Quà tặng',
    featured: true,
    stock: 40,
    active: true,
  },
  {
    id: 'tra-thai-nguyen',
    name: 'Trà xanh Thái Nguyên',
    short: 'Trà xanh Thái Nguyên',
    spec: '200 g',
    category: 'tra',
    priceVnd: 129000,
    costVnd: 62000,
    art: 'pouch-tea',
    sku: 'LT-TR-003',
    photos: [
      {
        src: 'products/tra-thai-nguyen-0.jpg',
        alt: 'Đồi chè xanh thành hàng ở Thái Nguyên',
        credit: {
          author: 'Bacthai20',
          license: 'CC0 1.0',
          page: 'https://commons.wikimedia.org/wiki/File:Tea_hill_in_Thai_Nguyen.jpg',
        },
      },
      {
        src: 'products/tra-thai-nguyen-1.jpg',
        alt: 'Ly thủy tinh trà xanh với lá trà nở bên trong',
        credit: {
          author: 'buechertiger',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/27109274@N06/4585933359',
        },
      },
    ],
    origin: 'Tân Cương, Thái Nguyên',
    altitude: '100 đến 200 m',
    process: 'Sao chảo, vò cuộn',
    profile: { body: 3, edge: 4, sweet: 3, aroma: 3 },
    notes: ['la-tuoi', 'hat-de'],
    brew: ['am'],
    blurb: 'Búp xanh tôm nõn, chát dịu, hậu ngọt, uống hằng ngày.',
    description:
      'Trà xanh búp hái một tôm hai lá, sao chảo và vò cuộn theo cách của người Tân Cương. Nước xanh nhạt, thơm cốm non, vị chát dịu rồi ngọt hậu. Hợp uống hằng ngày và tiếp khách.',
    details: [
      ['Khối lượng', '200 g'],
      ['Đóng gói', 'Túi zip hút chân không'],
      ['Bảo quản', 'Tránh ẩm và ánh nắng'],
    ],
    stock: 160,
    active: true,
  },
  {
    id: 'tra-sen',
    name: 'Trà sen Tây Hồ',
    short: 'Trà sen Tây Hồ',
    spec: '100 g',
    category: 'tra',
    priceVnd: 380000,
    costVnd: 190000,
    art: 'jar-lotus',
    sku: 'LT-TR-004',
    photos: [
      {
        src: 'products/tra-sen-1.jpg',
        alt: 'Bông sen trắng hồng nở rộ',
        credit: {
          author: 'fredwlangjr',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/44156646@N06/26560025693',
        },
      },
      {
        src: 'products/tra-sen-2.jpg',
        alt: 'Ấm và chén sứ xanh trắng rót trà',
        credit: {
          author: 'ePi.Longo',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/56278354@N00/3647538158',
        },
      },
    ],
    origin: 'Tây Hồ, Hà Nội',
    altitude: 'Trà Thái Nguyên, sen Hồ Tây',
    process: 'Ướp tay qua nhiều đêm',
    profile: { body: 2, edge: 2, sweet: 4, aroma: 5 },
    notes: ['hoa', 'mat'],
    brew: ['am'],
    blurb: 'Trà xanh ướp nhụy sen, thơm dịu và thanh.',
    description:
      'Trà xanh được ướp với nhụy sen hái lúc rạng sáng, ủ qua nhiều đêm cho hương ngấm đều. Nước trà vàng nhạt, thơm hương sen thanh, uống xong còn lưu lại trong khoang miệng. Đựng trong hũ sứ trắng.',
    details: [
      ['Khối lượng', '100 g'],
      ['Đóng gói', 'Hũ sứ có nắp'],
      ['Bảo quản', 'Tránh ẩm, tránh nơi có mùi mạnh'],
    ],
    badge: 'Quà tặng',
    stock: 35,
    active: true,
  },
  {
    id: 'phin-inox',
    name: 'Phin inox',
    short: 'Phin inox',
    spec: 'Inox 304, cỡ 6',
    category: 'dung-cu',
    priceVnd: 89000,
    costVnd: 38000,
    art: 'phin',
    sku: 'LT-DC-001',
    photos: [
      {
        src: 'products/phin-inox-1.jpg',
        alt: 'Phin pha cà phê đặt trên ly, cà phê nhỏ giọt',
        credit: {
          author: 'HungryHuy',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/142284085@N06/46829294495',
        },
      },
      {
        src: 'products/phin-inox-2.jpg',
        alt: 'Rót nước sôi vào phin cà phê',
        credit: {
          author: 'HungryHuy',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/142284085@N06/46829295635',
        },
      },
      {
        src: 'products/phin-inox-3.jpg',
        alt: 'Phin cà phê trên ly thủy tinh, nhìn thẳng',
        credit: {
          author: 'jonolist',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/46635911@N00/2320998896',
        },
      },
    ],
    origin: 'Làm tại Việt Nam',
    blurb: 'Lỗ lọc đều, nắp đậy giữ nhiệt, đủ cho một ly lớn.',
    description:
      'Phin inox 304 không gỉ, đáy khoan lỗ đều để cà phê nhỏ giọt đều tay. Có nắp đậy và đĩa nén, đặt vừa mọi cốc miệng 8 cm. Cỡ 6 pha được khoảng 180 ml.',
    details: [
      ['Chất liệu', 'Inox 304'],
      ['Dung tích', 'Cỡ 6, khoảng 180 ml'],
      ['Vệ sinh', 'Rửa nước nóng, sau đó phơi khô'],
    ],
    badge: 'Bán chạy',
    featured: true,
    stock: 200,
    active: true,
  },
  {
    id: 'bo-am-chen',
    name: 'Ấm chén Bát Tràng',
    short: 'Ấm chén Bát Tràng',
    spec: '1 ấm, 4 chén',
    category: 'dung-cu',
    priceVnd: 860000,
    costVnd: 480000,
    art: 'teapot',
    sku: 'LT-DC-002',
    photos: [
      {
        src: 'products/bo-am-chen-1.jpg',
        alt: 'Ấm trà và hai chén sứ trắng vẽ tre xanh',
        credit: {
          author: 'gifrancis',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/98682907@N00/144084905',
        },
      },
      {
        src: 'products/bo-am-chen-2.jpg',
        alt: 'Bộ ấm chén sứ trắng chấm điểm đỏ',
        credit: {
          author: 'Bridgman Pottery',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/31677689@N00/157341810',
        },
      },
    ],
    origin: 'Bát Tràng, Hà Nội',
    blurb: 'Một ấm, bốn chén, men trắng vẽ hoa văn chàm xanh.',
    description:
      'Bộ ấm chén men trắng nung ở nhiệt độ cao, vẽ tay họa tiết sen và sóng bằng men chàm. Một ấm 350 ml và bốn chén nhỏ, hợp pha trà cho gia đình. Đóng hộp gỗ có lót xốp, an toàn khi vận chuyển.',
    details: [
      ['Bộ gồm', '1 ấm 350 ml, 4 chén'],
      ['Chất liệu', 'Gốm men trắng, vẽ chàm'],
      ['Sử dụng', 'Dùng được với lò vi sóng, không dùng bếp gas'],
      ['Đóng gói', 'Hộp gỗ, lót xốp chống vỡ'],
    ],
    badge: 'Quà tặng',
    featured: true,
    stock: 25,
    active: true,
  },
  {
    id: 'tach-gom-doi',
    name: 'Cặp tách men rạn',
    short: 'Cặp tách men rạn',
    spec: '2 tách, 2 đĩa lót',
    category: 'dung-cu',
    priceVnd: 260000,
    costVnd: 130000,
    art: 'cups',
    sku: 'LT-DC-003',
    photos: [
      {
        src: 'products/tach-gom-doi-1.jpg',
        alt: 'Hai tách sứ đặt cạnh nhau trên khay',
        credit: {
          author: 'GoToVan',
          license: 'CC BY 2.0',
          page: 'https://www.flickr.com/photos/47022937@N03/10141472526',
        },
      },
      {
        src: 'products/tach-gom-doi-2.jpg',
        alt: 'Tách và đĩa gốm nâu mộc',
        credit: {
          author: 'Matt Biddulph',
          license: 'CC BY-SA 2.0',
          page: 'https://www.flickr.com/photos/51035707449@N01/8419392558',
        },
      },
    ],
    origin: 'Bát Tràng, Hà Nội',
    blurb: 'Hai tách 180 ml, men rạn giữ ấm, hợp cà phê và trà.',
    description:
      'Hai tách gốm men rạn màu kem, mỗi tách 180 ml, đi kèm đĩa lót. Thành dày giữ nhiệt lâu, miệng rộng vừa để ngửi hương trước khi uống. Dùng được cho cà phê phin, pha phễu và trà.',
    details: [
      ['Bộ gồm', '2 tách 180 ml, 2 đĩa lót'],
      ['Chất liệu', 'Gốm men rạn'],
      ['Vệ sinh', 'Rửa tay, tránh sốc nhiệt'],
    ],
    stock: 60,
    active: true,
  },
  {
    id: 'qua-sang-tay-nguyen',
    name: 'Quà Sáng Tây Nguyên',
    short: 'Quà Sáng Tây Nguyên',
    spec: 'Cà phê, phin và thiệp',
    category: 'qua',
    priceVnd: 329000,
    costVnd: 120000,
    art: 'gift-coffee',
    sku: 'LT-QU-001',
    origin: 'Lâm Đồng và Đắk Lắk',
    blurb: 'Một túi Phin Sài Gòn 250 g, một phin inox, thiệp viết tay.',
    description:
      'Hộp quà cho người mê cà phê phin: một túi Phin Sài Gòn 250 g, một phin inox 304 và thiệp viết tay theo lời bạn gửi. Đóng hộp giấy cứng, dây buộc kraft, sẵn sàng để tặng.',
    details: [
      ['Bộ gồm', 'Phin Sài Gòn 250 g, phin inox cỡ 6, thiệp'],
      ['Đóng gói', 'Hộp giấy cứng, lót chống va'],
    ],
    badge: 'Quà tặng',
    featured: true,
    stock: 50,
    active: true,
  },
  {
    id: 'qua-tra-viet',
    name: 'Quà Trà Việt',
    short: 'Quà Trà Việt',
    spec: '3 gói trà, cặp tách và thiệp',
    category: 'qua',
    priceVnd: 690000,
    costVnd: 260000,
    art: 'gift-tea',
    sku: 'LT-QU-002',
    origin: 'Mộc Châu, Hà Giang, Thái Nguyên',
    blurb: 'Ô long, shan tuyết, trà xanh mỗi loại 50 g cùng cặp tách men rạn.',
    description:
      'Ba vị trà đặc trưng mỗi loại 50 g: ô long Mộc Châu, shan tuyết Hà Giang và trà xanh Thái Nguyên, cùng cặp tách men rạn. Một cách gửi trọn ba vùng trà Việt tới người nhận, kèm thiệp viết tay.',
    details: [
      ['Bộ gồm', '3 gói trà 50 g, cặp tách men rạn, thiệp'],
      ['Đóng gói', 'Hộp giấy cứng, lót chống vỡ'],
    ],
    badge: 'Quà tặng',
    stock: 30,
    active: true,
  },
];

export const productById = (id) => PRODUCTS.find((p) => p.id === id);
export const categoryById = (id) => CATEGORIES.find((c) => c.id === id);

// ── Dùng cho trang Cách hoạt động: giỏ hàng rút gọn 3 món ─────────────
export const DEMO_PRODUCT_IDS = ['ca-phe-robusta', 'phin-inox', 'tra-o-long'];
export const DEFAULT_CART = { 'ca-phe-robusta': 2, 'phin-inox': 1 };

export function cartTotalVnd(cart) {
  return PRODUCTS.reduce((sum, p) => sum + p.priceVnd * (cart[p.id] ?? 0), 0);
}
