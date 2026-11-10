// Danh mục nguồn của dự án: một nơi duy nhất cho mọi liên kết, dùng chung cho báo cáo LaTeX (scripts/finance-model.mjs
// sinh bảng "nguồn của từng số liệu"), cho slide và cho phần chú thích trong cửa hàng.
// Quy ước: mỗi số liệu thuộc đúng một loại.
//   Công bố   số do một bên khác công bố, có liên kết để bấm vào kiểm tra
//   Đối chiếu số nhóm đặt ra, kèm khoảng giá trị đã công bố để thấy mức đặt có hợp lý không
//   Giả định  số nhóm tự đặt, chưa có nguồn công bố, ghi rõ để người đọc biết cần đo lại
//   Tính      số suy ra từ các số khác bằng công thức trong mô hình tài chính
// Mọi liên kết dưới đây đã được mở và đọc lại trong tháng 10 năm 2026.

export const SOURCES = {
  // Thị trường và người dùng
  economySea: {
    org: 'Google, Temasek, Bain (qua Bộ Công Thương)',
    title: 'e-Conomy SEA 2025',
    url: 'https://vntr.moit.gov.vn/vi/news/e-conomy-sea-2025-report-aseans-digital-economy-on-track-to-surpass-usd-300-billion',
  },
  vneconomy4: {
    org: 'VnEconomy',
    title: '2025 revenue for top 4 e-commerce giants estimated at $16.5 bln',
    url: 'https://en.vneconomy.vn/2025-revenue-for-top-4-e-commerce-giants-estimated-at-165-bln.htm',
  },
  datareportal: { org: 'DataReportal', title: 'Digital 2026: Vietnam', url: 'https://datareportal.com/reports/digital-2026-vietnam' },
  vnBriefing: {
    org: 'Vietnam Briefing',
    title: 'Vietnam coffee market: a deep dive into its consumers, challenges, and prospects',
    url: 'https://www.vietnam-briefing.com/news/vietnam-coffee-market-a-deep-dive-into-its-consumers-challenges-and-prospects.html',
  },
  kenResearch: {
    org: 'Ken Research',
    title: 'Vietnam Coffee Market Outlook to 2030',
    url: 'https://www.kenresearch.com/industry-reports/vietnam-coffee-market.md',
  },
  baoLaoCaiChe: {
    org: 'Báo Lào Cai',
    title: 'Xuất khẩu sụt giảm, chè Việt chinh phục thị trường nội địa',
    url: 'https://baolaocai.vn/xuat-khau-sut-giam-che-viet-chinh-phuc-thi-truong-noi-dia-post879694.html',
  },
  imarc: { org: 'IMARC Group', title: 'Vietnam green tea market', url: 'https://www.imarcgroup.com/report/vi/vietnam-green-tea-market' },
  // Giá thị trường
  robustaGia: {
    org: 'Báo Lào Cai',
    title: 'Giá cà phê hôm nay 11/9/2026',
    url: 'https://baolaocai.vn/gia-ca-phe-hom-nay-1192026-robusta-va-arabica-dong-loat-di-len-post909144.html',
  },
  bachHoaXanh: { org: 'Bách hóa xanh', title: 'Cà phê phin rang xay', url: 'https://www.bachhoaxanh.com/ca-phe-phin-rang-xay' },
  lotte: {
    org: 'Lotte Mart',
    title: 'Trà xanh Thái Nguyên cao cấp 200 g',
    url: 'https://www.lottemart.vn/vi-cgy/product/tra-xanh-thai-nguyen-cao-cap-tra-dai-gia-hut-chan-khong-goi-200g-8935137602457-p11505',
  },
  shanTuyet: {
    org: 'Báo Hà Tĩnh',
    title: 'Trà shan tuyết Hà Giang giá bao nhiêu, mua ở đâu tốt nhất',
    url: 'https://baohatinh.vn/tra-shan-tuyet-ha-giang-gia-bao-nhieu-mua-o-dau-tot-nhat-post286645.html',
  },
  // Vận hành và marketing
  ghtk: { org: 'Giao Hàng Tiết Kiệm', title: 'Giao hàng tiêu chuẩn', url: 'https://ghtk.vn/blog/giao-hang-tieu-chuan/' },
  ecomobi: { org: 'Ecomobi', title: 'TikTok Ads có hiệu quả không 2026', url: 'https://ecomobi.com/vi/tiktok-ads-co-hieu-qua-khong-2026/' },
  lebesgue: { org: 'Lebesgue', title: 'TikTok Ads benchmarks', url: 'https://lebesgue.io/blog/tiktok-ads-benchmarks' },
  luongToiThieu: {
    org: 'LuatVietnam',
    title: 'Mức lương tối thiểu vùng từ 01/01/2026 (Nghị định 293/2025/NĐ-CP)',
    url: 'https://luatvietnam.vn/lao-dong-tien-luong/muc-luong-toi-thieu-vung-cua-34-tinh-thanh-tu-01-01-2026-562-103349-article.html',
  },
  cloudflare: { org: 'Cloudflare', title: 'Pages platform limits', url: 'https://developers.cloudflare.com/pages/platform/limits' },
  tenMienVn: {
    org: 'VnEconomy',
    title: 'Phí duy trì tên miền .vn (Thông tư 10/2025/TT-BTC)',
    url: 'https://vneconomy.vn/tu-3-5-phi-duy-tri-su-dung-ten-mien-quoc-gia-vn-cao-nhat-40-trieu-dong-nam.htm',
  },
  // Thanh toán
  paypalPhi: { org: 'PayPal Việt Nam', title: 'Phí merchant (cập nhật 28/05/2026)', url: 'https://www.paypal.com/vn/webapps/mpp/merchant-fees' },
  namABankQr: {
    org: 'Ngân hàng Nam A Bank',
    title: 'Biểu phí dịch vụ áp dụng cho đơn vị chấp nhận thanh toán (hiệu lực 21/10/2025, QR VNPAY 0,5% giá trị giao dịch)',
    url: 'https://www.namabank.com.vn/Data/Sites/1/media/truy-cap-nhanh/bieu-phi/khdn/bi%E1%BB%81u-ph%C3%AD-d%E1%BB%8Bch-v%E1%BB%A5-%C3%A1p-d%E1%BB%A5ng-cho-%C4%91%C6%A1n-v%E1%BB%8B-ch%E1%BA%A5p-nh%E1%BA%ADn-thanh-to%C3%A1n.pdf',
  },
  qrThai: {
    org: 'Thị trường tài chính tiền tệ',
    title: 'Thanh toán QR liên thông Việt Nam và Thái Lan (công bố 17/11/2022)',
    url: 'https://thitruongtaichinhtiente.vn/print/43248.html',
  },
  // Pháp lý
  luatTmdt: {
    org: 'LuatVietnam',
    title: 'Luật Thương mại điện tử số 122/2025/QH15',
    url: 'https://luatvietnam.vn/tin-van-ban-moi/da-co-luat-thuong-mai-dien-tu-2025-so-122-2025-qh15-186-106402-article.html',
  },
  moitTmdt: {
    org: 'Bộ Công Thương',
    title: 'Phổ biến Luật Thương mại điện tử và Nghị định 248/2026/NĐ-CP',
    url: 'https://moit.gov.vn/tin-tuc/bo-cong-thuong-pho-bien-luat-thuong-mai-dien-tu-va-nghi-dinh-so-248-2026-nd-cp.html',
  },
  nd85: {
    org: 'LuatVietnam',
    title: 'Điểm mới của Nghị định 85/2021/NĐ-CP về thương mại điện tử',
    url: 'https://luatvietnam.vn/doanh-nghiep/diem-moi-cua-nghi-dinh-85-2021-ve-thuong-mai-dien-tu-561-33179-article.html',
  },
  luatNguoiTieuDung: {
    org: 'LuatVietnam',
    title: 'Luật Bảo vệ quyền lợi người tiêu dùng 2023',
    url: 'https://luatvietnam.vn/thuong-mai/luat-bao-ve-quyen-loi-nguoi-tieu-dung-2023-so-19-2023-qh15-259732-d1.html',
  },
  luatDuLieu: {
    org: 'Thị trường tài chính tiền tệ',
    title: 'Luật Bảo vệ dữ liệu cá nhân (hiệu lực 01/01/2026)',
    url: 'https://thitruongtaichinhtiente.vn/nhung-diem-chinh-can-luu-y-tai-luat-bao-ve-du-lieu-ca-nhan-chinh-thuc-co-hieu-luc-tu-ngay-1-1-2026-75881.html',
  },
  atvstp: {
    org: 'Thư viện pháp luật',
    title: 'Kinh doanh thực phẩm đã bao gói sẵn',
    url: 'https://thuvienphapluat.vn/hoi-dap-phap-luat/kinh-doanh-thuc-pham-da-bao-goi-san-phai-co-giay-chung-nhan-co-so-du-dieu-kien-an-toan-thuc-pham-306842.html',
  },
  thueOnline: {
    org: 'DH Tax Law',
    title: 'Thuế với bán hàng online 2026',
    url: 'https://www.dhtaxlaw.com.vn/tien-tu-ban-hang-online-co-phai-dong-thue-khong-quy-dinh-moi-nhat-nam-2026',
  },
  qd2345: {
    org: 'LuatVietnam',
    title: 'Chuyển khoản trên 10 triệu đồng phải xác thực sinh trắc học (Quyết định 2345/QĐ-NHNN)',
    url: 'https://luatvietnam.vn/tin-van-ban-moi/tu-2024-chuyen-khoan-tren-10-trieu-dong-phai-xac-thuc-sinh-trac-hoc-186-96491-article.html',
  },
  // Ảnh
  anhDoiChe: {
    org: 'Bacthai20, Wikimedia Commons, CC0',
    title: 'Tea hill in Thai Nguyen',
    url: 'https://commons.wikimedia.org/wiki/File:Tea_hill_in_Thai_Nguyen.jpg',
  },
  anhCaPhe: {
    org: 'Daniel Schearf (VOA), Wikimedia Commons, phạm vi công cộng',
    title: 'Vietnam coffee beans VOA',
    url: 'https://commons.wikimedia.org/wiki/File:Vietnam_coffee_beans_VOA.jpg',
  },
  anhLaTra: {
    org: 'たね (Tane), Wikimedia Commons, CC BY-SA 3.0',
    title: 'Green tea leaves',
    url: 'https://commons.wikimedia.org/wiki/File:Green_tea_leaves.jpg',
  },
  anhPhin: {
    org: 'Dragfyre, Wikimedia Commons, CC BY-SA 3.0',
    title: 'Highlands Coffee drip filter and cup',
    url: 'https://commons.wikimedia.org/wiki/File:Highlands_Coffee_drip_filter_and_cup.jpg',
  },
};

/** Liên kết Markdown tới một nguồn; `label` mặc định là tên tổ chức. */
export const ref = (key, label) => {
  const s = SOURCES[key];
  if (!s) throw new Error(`Không có nguồn "${key}"`);
  return `[${label ?? s.org}](${s.url})`;
};

/**
 * Bảng "nguồn của từng số liệu": mỗi hàng là [số liệu, giá trị trong dự án, loại, nguồn hoặc cơ sở (Markdown)].
 * `ctx` nhận các số tính từ mô hình tài chính để bảng không bao giờ lệch mô hình. `lang` là 'vi' hoặc 'en'.
 */
export function figureRows({ products, ue, fixedYear1, shipAssumed, shipSensitivity, lang = 'vi' }) {
  const EN = lang === 'en';
  const t = (vi, en) => (EN ? en : vi);
  const vnd = (n) => Math.round(n).toLocaleString(EN ? 'en-US' : 'vi-VN');
  const dong = (n) => `${vnd(n)} ${t('₫', 'VND')}`;
  const price = (id) => products.find((p) => p.id === id)?.priceVnd;
  const robusta = price('ca-phe-robusta');
  const traXanh = price('tra-thai-nguyen');
  const shan = price('tra-shan-tuyet');
  const up = (a, b) => `${Math.round((a / b - 1) * 100)}%`;
  const K = { pub: t('Công bố', 'Published'), chk: t('Đối chiếu', 'Cross-checked'), asm: t('Giả định', 'Assumption'), calc: t('Tính', 'Calculated') };
  const rows = [
    // Thị trường và người dùng
    [
      t('Quy mô kinh tế số Việt Nam, 2025', 'Size of the Vietnam digital economy, 2025'),
      t('Khoảng 39 tỷ USD, tăng 17%', 'About USD 39 billion, up 17%'),
      K.pub,
      ref('economySea'),
    ],
    [
      t('Doanh thu bốn sàn thương mại điện tử lớn, 2025', 'Revenue of the four largest e-commerce marketplaces, 2025'),
      t(
        '16,5 tỷ USD, tăng gần 35%; Shopee khoảng 56%, TikTok Shop khoảng 41% thị phần',
        'USD 16.5 billion, up almost 35%; Shopee about 56%, TikTok Shop about 41% of the market',
      ),
      K.pub,
      ref('vneconomy4'),
    ],
    [
      t('Người dùng internet và mạng xã hội', 'Internet and social media users'),
      t(
        '85,6 triệu người dùng internet (84,2% dân số); Zalo 78,3 triệu, Facebook 79,0 triệu, TikTok 76,1 triệu',
        '85.6 million internet users (84.2% of the population); Zalo 78.3 million, Facebook 79.0 million, TikTok 76.1 million',
      ),
      K.pub,
      ref('datareportal'),
    ],
    [
      t('Tiêu thụ cà phê bình quân đầu người', 'Coffee consumption per person'),
      t('2,5 đến 3 kg mỗi năm, châu Âu 6 đến 8 kg', '2.5 to 3 kg a year, Europe 6 to 8 kg'),
      K.pub,
      ref('vnBriefing'),
    ],
    [
      t('Quy mô thị trường cà phê Việt Nam', 'Size of the Vietnam coffee market'),
      t(
        '1,46 tỷ USD (2025), 2,25 tỷ USD (2031); chỉ để tham khảo xu hướng',
        'USD 1.46 billion (2025), USD 2.25 billion (2031); used only as a trend reference',
      ),
      K.pub,
      ref('kenResearch'),
    ],
    [
      t('Trà nội địa so với xuất khẩu', 'Domestic versus exported tea'),
      t(
        'Giá trị gấp khoảng 1,64 lần, giá bán bình quân cao hơn khoảng 4,3 lần',
        'About 1.64 times the value, with an average selling price about 4.3 times higher',
      ),
      K.pub,
      ref('baoLaoCaiChe'),
    ],
    // Giá thị trường và định giá
    [
      t('Giá cà phê Robusta nhân xanh', 'Green Robusta coffee price'),
      t('95.000 đến 95.500 ₫ mỗi kg (11/09/2026)', 'VND 95,000 to 95,500 per kg (11 Sep 2026)'),
      K.pub,
      ref('robustaGia'),
    ],
    [
      t('Giá lẻ cà phê rang xay đại trà', 'Retail price of mass-market ground coffee'),
      t(
        'Trung Nguyên 500 g: 122.000 ₫; Phương Vy 500 g: 92.000 ₫; Highlands 200 g: 97.000 ₫',
        'Trung Nguyên 500 g: VND 122,000; Phương Vy 500 g: VND 92,000; Highlands 200 g: VND 97,000',
      ),
      K.pub,
      ref('bachHoaXanh'),
    ],
    [
      t('Giá lẻ trà xanh Thái Nguyên', 'Retail price of Thai Nguyen green tea'),
      t('93.900 ₫ cho gói 200 g', 'VND 93,900 for a 200 g pack'),
      K.pub,
      ref('lotte'),
    ],
    [
      t('Giá lẻ trà shan tuyết Hà Giang', 'Retail price of Ha Giang shan tuyet tea'),
      t('850.000 đến 1.500.000 ₫ mỗi kg', 'VND 850,000 to 1,500,000 per kg'),
      K.pub,
      ref('shanTuyet'),
    ],
    [
      t('Giá bán Robusta Buôn Ma Thuột 500 g', 'Price of Robusta Buôn Ma Thuột 500 g'),
      dong(robusta),
      K.chk,
      t(
        `Cao hơn hàng đại trà ${up(robusta, 122000)} đến ${up(robusta, 92000)} (so với 92.000 đến 122.000 ₫ của cùng cỡ 500 g). Đây là chủ ý "premium dễ tiếp cận" ở chương 4.`,
        `${up(robusta, 122000)} to ${up(robusta, 92000)} above mass-market (against VND 92,000 to 122,000 for the same 500 g pack). This is the deliberate "accessible premium" of chapter 4.`,
      ),
    ],
    [
      t('Giá bán Trà xanh Thái Nguyên 200 g', 'Price of Thai Nguyen green tea 200 g'),
      dong(traXanh),
      K.chk,
      t(
        `Cao hơn ${up(traXanh, 93900)} so với 93.900 ₫ của gói cùng cỡ ở Lotte Mart, vì có ngày sao và đóng hộp.`,
        `${up(traXanh, 93900)} above the VND 93,900 of a pack of the same size at Lotte Mart, because it carries the firing date and comes in a tin.`,
      ),
    ],
    [
      t('Giá bán Shan tuyết Hà Giang 200 g', 'Price of Ha Giang shan tuyet 200 g'),
      t(`${dong(shan)} (${dong(shan * 5)} mỗi kg)`, `${dong(shan)} (${dong(shan * 5)} per kg)`),
      K.chk,
      t(
        'Cao hơn khoảng giá bán lẻ 850.000 đến 1.500.000 ₫ mỗi kg vì là dòng cây cổ thụ đóng hộp thiếc; đây là sản phẩm cao nhất của danh mục.',
        'Above the retail range of VND 850,000 to 1,500,000 per kg because it is an ancient-tree tea in a tin; it is the highest-priced item in the range.',
      ),
    ],
    [
      t('Giá vốn Robusta Buôn Ma Thuột 500 g', 'Cost of Robusta Buôn Ma Thuột 500 g'),
      dong(98000),
      K.chk,
      t(
        `Nhân xanh 95.000 ₫ mỗi kg; nhóm ước cần khoảng 0,6 kg nhân xanh cho 500 g rang (giả định, cần kiểm chứng với cơ sở rang), tức khoảng 57.000 ₫ nguyên liệu. Phần còn lại đến 98.000 ₫ là công rang, bao bì có van, tem và hao hụt. ${ref('robustaGia', 'Giá nhân xanh')}.`,
        `Green beans at VND 95,000 per kg; the team estimates about 0.6 kg of green beans for 500 g roasted (an assumption to verify with a roaster), roughly VND 57,000 of raw material. The rest up to VND 98,000 is roasting labor, valved packaging, labels and shrinkage. ${ref('robustaGia', 'Green-bean price')}.`,
      ),
    ],
    [
      t('Giá vốn các sản phẩm còn lại', 'Cost of the other products'),
      t('Bằng 36% đến 57% giá bán', '36% to 57% of the selling price'),
      K.asm,
      t(
        'Nhóm tự ước, lưu trong shared/data/catalog.js (costVnd); sẽ thay bằng báo giá thật khi có nhà cung cấp.',
        "The team's own estimate, stored in shared/data/catalog.js (costVnd); to be replaced by real quotes once suppliers are chosen.",
      ),
    ],
    // Marketing và vận hành
    [
      t('Chi phí mỗi lượt truy cập từ quảng cáo', 'Cost per visit from advertising'),
      dong(4000),
      K.chk,
      t(
        `Nằm trong khoảng 3.000 đến 5.000 ₫ mỗi lượt nhấp của quảng cáo TikTok ở Việt Nam (${ref('ecomobi')}).`,
        `Within the VND 3,000 to 5,000 per click of TikTok ads in Vietnam (${ref('ecomobi')}).`,
      ),
    ],
    [
      t('Tỷ lệ chuyển đổi', 'Conversion rate'),
      t('1,6% (tháng 1 đến 3), 2,0% (tháng 4 đến 6), 2,3% (từ tháng 7)', '1.6% (months 1 to 3), 2.0% (months 4 to 6), 2.3% (from month 7)'),
      K.chk,
      t(
        `Quanh mức trung bình 1,92% của quảng cáo TikTok (tỷ lệ nhấp 0,61%) theo ${ref('lebesgue')}; nhóm đặt thấp ở đầu rồi tăng khi có đánh giá và khách quen.`,
        `Around the 1.92% average of TikTok ads (click-through rate 0.61%) per ${ref('lebesgue')}; the team sets it low at first and raises it as reviews and repeat customers appear.`,
      ),
    ],
    [
      t('Phí đơn vị vận chuyển trả cho một đơn', 'Carrier fee paid per order'),
      dong(shipAssumed),
      K.chk,
      t(
        `Biểu phí giao tiêu chuẩn công bố của ${ref('ghtk', 'GHTK')}: cùng tỉnh 16.500 đến 30.000 ₫, liên tỉnh 30.000 đến 40.000 ₫ cho 3 kg đầu. ${dong(shipAssumed)} là mức bình quân nhóm giả định cho đơn tập trung ở ba thành phố lớn và có thương lượng theo khối lượng; nếu phải trả 35.000 ₫ thì đóng góp một đơn giảm 7.000 ₫ và điểm hòa vốn tăng lên ${shipSensitivity} đơn mỗi tháng.`,
        `The published standard delivery rates of ${ref('ghtk', 'GHTK')}: same province VND 16,500 to 30,000, inter-province VND 30,000 to 40,000 for the first 3 kg. ${dong(shipAssumed)} is the average the team assumes for orders concentrated in the three big cities with volume negotiation; if the fee were VND 35,000, contribution per order would drop by VND 7,000 and break-even would rise to ${shipSensitivity} orders a month.`,
      ),
    ],
    [
      t('Chi phí đóng gói', 'Packing cost'),
      t('8.000 ₫ mỗi đơn', 'VND 8,000 per order'),
      K.asm,
      t('Túi, hộp, băng keo, tem, thiệp; cần đo lại khi đóng gói thật.', 'Bags, boxes, tape, labels, cards; to be re-measured with real packing.'),
    ],
    [
      t('Lượt truy cập tự nhiên và tốc độ tăng', 'Organic visits and growth rate'),
      t('1.200 lượt tháng đầu, tăng 16% mỗi tháng (kịch bản cơ sở)', '1,200 visits in month 1, growing 16% a month (base case)'),
      K.asm,
      t(
        'Nhóm tự đặt; ba kịch bản (thận trọng, cơ sở, lạc quan) là cách kiểm tra độ nhạy.',
        'Set by the team; the three scenarios (conservative, base, optimistic) test the sensitivity.',
      ),
    ],
    [
      t('Khách cũ mua lại', 'Returning customers'),
      t('20% số đơn tháng trước', "20% of last month's orders"),
      K.asm,
      t('Nhóm tự đặt; sẽ đo bằng chỉ số giữ chân.', 'Set by the team; to be measured with retention metrics.'),
    ],
    [
      t('Lương nhân viên vận hành năm 1', 'Operations staff salary, year 1'),
      t('8.500.000 ₫ mỗi tháng', 'VND 8,500,000 per month'),
      K.chk,
      t(
        `Cao hơn lương tối thiểu vùng I là 5.310.000 ₫ mỗi tháng từ 01/01/2026 (${ref('luongToiThieu', 'Nghị định 293/2025/NĐ-CP')}).`,
        `Above the region-I minimum wage of VND 5,310,000 per month from 1 January 2026 (${ref('luongToiThieu', 'Decree 293/2025/ND-CP')}).`,
      ),
    ],
    [
      t('Chi phí máy chủ API nhỏ', 'Cost of a small API server'),
      t(
        'Khoảng 150.000 ₫ mỗi tháng, nằm trong dòng "Tên miền, phần mềm, kế toán" 500.000 ₫',
        'About VND 150,000 per month, inside the VND 500,000 "Domain, software, accounting" line',
      ),
      K.asm,
      t(
        'Nhóm tự ước cho một máy chủ ảo cấu hình thấp chạy Node và SQLite; chưa có báo giá của nhà cung cấp, cần hỏi giá trước khi vận hành.',
        "The team's estimate for a low-spec virtual server running Node and SQLite; no provider quote yet, which must be obtained before going live.",
      ),
    ],
    [
      t('Chi phí lưu trữ giao diện tĩnh năm 1', 'Static front-end hosting cost, year 1'),
      dong(0),
      K.pub,
      t(
        `Gói miễn phí của Cloudflare Pages: 500 lượt dựng mỗi tháng, băng thông không giới hạn cho tài nguyên tĩnh (${ref('cloudflare')}).`,
        `The free Cloudflare Pages plan: 500 builds a month and unlimited bandwidth for static assets (${ref('cloudflare')}).`,
      ),
    ],
    [
      t('Chi phí cố định mỗi tháng năm 1', 'Fixed cost per month, year 1'),
      dong(fixedYear1),
      K.calc,
      t(
        'Tổng các dòng ở bảng chi phí cố định (chương 4); từng dòng là giả định hoặc đối chiếu như trên.',
        'The sum of the lines in the fixed-cost table (chapter 4); each line is an assumption or cross-checked as above.',
      ),
    ],
    [
      t('Đóng góp trên một đơn', 'Contribution per order'),
      dong(ue.contribution),
      K.calc,
      t(
        'Doanh thu hàng hóa trừ giá vốn, phí thanh toán, vận chuyển ròng và đóng gói, trung bình trên bộ đơn mẫu (scripts/finance-model.mjs).',
        'Merchandise revenue minus cost of goods, payment fees, net shipping and packing, averaged over the sample orders (scripts/finance-model.mjs).',
      ),
    ],
    [
      t('Cơ cấu thanh toán mẫu', 'Sample payment mix'),
      t('Thẻ 40%, VietQR 31%, ví điện thoại 22%, PayPal 7%', 'Card 40%, VietQR 31%, mobile wallet 22%, PayPal 7%'),
      K.asm,
      t('Nhóm tự đặt cho bộ dữ liệu mẫu của dashboard và mô hình tài chính.', 'Set by the team for the dashboard sample data and the financial model.'),
    ],
    // Thanh toán
    [
      t('Phí PayPal tại Việt Nam', 'PayPal fee in Vietnam'),
      t('4,40% cộng 0,30 USD mỗi giao dịch thương mại quốc tế', '4.40% plus USD 0.30 per international commercial transaction'),
      K.pub,
      t(
        `${ref('paypalPhi')}: PayPal ở Việt Nam luôn đi đường quốc tế nên mọi đơn đều chịu mức này.`,
        `${ref('paypalPhi')}: PayPal in Vietnam always takes the international route, so every order bears this rate.`,
      ),
    ],
    [
      t('Tổng phí PayPal cho đơn 500.000 ₫', 'Total PayPal fee on a VND 500,000 order'),
      t('47.120 ₫ (9,42%)', 'VND 47,120 (9.42%)'),
      K.calc,
      t(
        'Gồm 4,40% (22.000 ₫), 0,30 USD (tỷ giá giả định 25.400 ₫ mỗi USD, khoảng 7.620 ₫) và chênh lệch quy đổi tiền tệ 3,5% (17.500 ₫, số minh họa).',
        'Made of 4.40% (VND 22,000), USD 0.30 (assumed rate VND 25,400 per USD, about VND 7,620) and a 3.5% currency-conversion spread (VND 17,500, illustrative).',
      ),
    ],
    [
      t('Phí VietQR', 'VietQR fee'),
      t('0,50% (1.000 ₫ NAPAS và 0,3% phía ngân hàng)', '0.50% (VND 1,000 NAPAS and 0.3% on the bank side)'),
      K.chk,
      t(
        `Khớp mức QR 0,5% giá trị giao dịch trong biểu phí hiệu lực 21/10/2025 của ${ref('namABankQr', 'Nam A Bank')}.`,
        `Matches the 0.5% of transaction value for QR in the fee schedule effective 21 October 2025 of ${ref('namABankQr', 'Nam A Bank')}.`,
      ),
    ],
    [
      t('Phí thẻ Visa, Mastercard và ví điện thoại', 'Visa, Mastercard and mobile-wallet fee'),
      t('2,52% cho thẻ trong nước, 4,85% cho thẻ phát hành ở nước ngoài', '2.52% for domestic cards, 4.85% for cards issued abroad'),
      K.asm,
      t(
        'Biểu phí minh họa để học cơ chế chia phí giữa ngân hàng phát hành, mạng thẻ và ngân hàng thanh toán, không phải báo giá của tổ chức nào (shared/data/feeSchedules.js).',
        'An illustrative schedule to learn how fees are split between issuing bank, card network and acquiring bank; not a quote from any institution (shared/data/feeSchedules.js).',
      ),
    ],
    [
      t('Thanh toán QR liên thông Việt Nam và Thái Lan', 'Vietnam-Thailand interoperable QR payment'),
      t('Công bố ngày 17/11/2022', 'Announced on 17 November 2022'),
      K.pub,
      `${ref('qrThai')}.`,
    ],
  ];
  return rows;
}
