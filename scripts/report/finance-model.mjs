// npm run finance
//
// Mô hình tài chính của Lách Tách cho báo cáo (phần 2.2 và 2.4). Mọi con số trong báo cáo về chi phí, điểm hòa vốn,
// doanh thu và lợi nhuận đều đến từ đây, để báo cáo, dashboard và mã nguồn luôn khớp nhau.
//
// Đơn vị: đồng Việt Nam. Giá bán, giá vốn lấy từ shared/data/catalog.js; phí thanh toán tính bằng shared/domain/fees.js;
// rổ hàng điển hình lấy từ bộ dữ liệu mẫu của dashboard (shared/commerce/analytics.js, hạt giống cố định).
// Các tham số còn lại là GIẢ ĐỊNH của nhóm, ghi rõ ở ASSUMPTIONS và được trình bày như giả định trong báo cáo.
//
// Kết quả: bao-cao/du-lieu/tai-chinh.json và các đoạn Markdown được chèn vào báo cáo.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { sampleData } from '#shared/commerce/analytics.js';
import { CATEGORIES, PRODUCTS } from '#shared/data/catalog.js';
import { METHODS } from '#shared/data/methods.js';
import { computeFees } from '#shared/domain/fees.js';

import { DIRS } from '../paths.mjs';
import { mdTableToTex } from './latex.mjs';
import { figureRows, ref } from './sources.mjs';

const root = DIRS.web;
const outDirFor = (lang) => join(DIRS.report, lang === 'en' ? 'du-lieu-en' : 'du-lieu');
mkdirSync(outDirFor('vi'), { recursive: true });

// ── Giả định ──────────────────────────────────────────────────────
export const ASSUMPTIONS = {
  packagingPerOrder: 8_000, // túi, hộp, băng keo, tem, thiệp
  carrierDomestic: 28_000, // phí đơn vị vận chuyển trả cho một đơn nội địa (cửa hàng trả, khách trả phí giao riêng)
  cpc: 4_000, // chi phí mỗi lượt truy cập từ quảng cáo
  organicStart: 1_200, // lượt truy cập tự nhiên (không trả tiền) tháng đầu
  repeatShare: 0.2, // phần đơn tháng này là khách cũ mua lại = 20% số đơn tháng trước
  ordersPerCustomer12m: 1.8, // số đơn trung bình một khách mua trong 12 tháng đầu (giả định)
  crByMonth: (m) => (m <= 3 ? 0.016 : m <= 6 ? 0.02 : 0.023), // tỷ lệ chuyển đổi tăng dần khi có đánh giá và khách quen
};

// Chi phí cố định mỗi tháng theo năm. Các dòng tăng khi thêm nhân sự và ngân sách quảng cáo ở năm sau.
export const FIXED = [
  {
    key: 'staffOps',
    label: 'Nhân viên vận hành và đóng gói',
    labelEn: 'Operations and packing staff',
    y: [8_500_000, 12_000_000, 16_000_000],
    note: 'Năm 1: 1 người, cao hơn lương tối thiểu vùng I (5.310.000 ₫/tháng theo Nghị định 293/2025/NĐ-CP)',
    noteEn: 'Year 1: one person, above the region-I minimum wage (VND 5,310,000 per month under Decree 293/2025/ND-CP)',
  },
  {
    key: 'staffMkt',
    label: 'Marketing và nội dung (bán thời gian)',
    labelEn: 'Marketing and content (part-time)',
    y: [6_000_000, 12_000_000, 18_000_000],
    note: 'Năm 2 chuyển sang toàn thời gian',
    noteEn: 'Full-time from year 2',
  },
  { key: 'space', label: 'Thuê kho nhỏ, điện nước', labelEn: 'Small warehouse rent, utilities', y: [6_000_000, 8_000_000, 10_000_000], note: '', noteEn: '' },
  {
    key: 'ads',
    label: 'Ngân sách quảng cáo trả tiền',
    labelEn: 'Paid advertising budget',
    y: [15_000_000, 20_000_000, 25_000_000],
    note: 'Quảng cáo mạng xã hội, tìm kiếm, nhà sáng tạo nội dung',
    noteEn: 'Social media ads, search, content creators',
  },
  {
    key: 'tools',
    label: 'Tên miền, phần mềm, kế toán',
    labelEn: 'Domain, software, accounting',
    y: [500_000, 800_000, 1_200_000],
    note: 'Giao diện tĩnh dùng gói miễn phí; máy chủ API nhỏ khoảng 150.000 ₫ mỗi tháng nằm trong dòng này (giả định, cần báo giá)',
    noteEn: 'The static front end uses a free plan; a small API server of about VND 150,000 per month is included in this line (assumption, needs a quote)',
  },
  { key: 'other', label: 'Dự phòng và chi khác', labelEn: 'Contingency and other', y: [3_000_000, 4_000_000, 5_000_000], note: '', noteEn: '' },
];
export const fixedAt = (year) => FIXED.reduce((s, f) => s + f.y[year - 1], 0);

export const STARTUP = [
  {
    label: 'Hàng tồn kho đầu kỳ (khoảng 400 gói cà phê và trà, dụng cụ)',
    labelEn: 'Opening inventory (about 400 packs of coffee and tea, brewing tools)',
    vnd: 60_000_000,
  },
  { label: 'Dụng cụ đóng gói: máy hàn miệng túi, cân, máy in tem', labelEn: 'Packing equipment: bag sealer, scale, label printer', vnd: 20_000_000 },
  { label: 'Thiết kế nhận diện, chụp ảnh sản phẩm', labelEn: 'Brand identity design, product photography', vnd: 15_000_000 },
  { label: 'Quảng cáo ra mắt', labelEn: 'Launch advertising', vnd: 30_000_000 },
  { label: 'Tư vấn pháp lý, đăng ký kinh doanh, công bố sản phẩm', labelEn: 'Legal advice, business registration, product declaration', vnd: 10_000_000 },
  { label: 'Dự phòng', labelEn: 'Contingency', vnd: 15_000_000 },
];

// ── Đơn vị kinh tế trên một đơn ───────────────────────────────────
export function unitEconomics() {
  const { orders } = sampleData({ products: PRODUCTS, today: new Date(2026, 9, 5) });
  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));
  const n = orders.length;
  const sum = (pick) => orders.reduce((s, o) => s + pick(o), 0) / n;
  const merch = sum((o) => o.subtotalVnd - o.discountVnd);
  const cogs = sum((o) => o.items.reduce((a, i) => a + byId[i.id].costVnd * i.qty, 0));
  const fees = sum((o) => computeFees({ method: o.method, country: o.country, grossSettleMinor: o.totalVnd })?.totalFeeMinor ?? 0);
  const shipCost = ASSUMPTIONS.carrierDomestic; // chỉ giao trong nước
  const shipCollected = sum((o) => o.shippingVnd);
  const netShip = shipCost - shipCollected;
  const packaging = ASSUMPTIONS.packagingPerOrder;
  const contribution = merch - cogs - fees - netShip - packaging;
  return {
    orders: n,
    domesticShare: orders.filter((o) => o.country === 'VN').length / n,
    units: sum((o) => o.items.reduce((a, i) => a + i.qty, 0)),
    merch: Math.round(merch),
    cogs: Math.round(cogs),
    fees: Math.round(fees),
    netShip: Math.round(netShip),
    packaging,
    contribution: Math.round(contribution),
    grossMarginPct: (merch - cogs) / merch,
    contributionPct: contribution / merch,
  };
}

// ── Dự báo ────────────────────────────────────────────────────────
// `holdCosts`: kịch bản thận trọng giữ nguyên chi phí năm 1 (đóng băng tuyển dụng và tăng ngân sách) vì doanh thu chưa đạt.
const SCENARIOS = {
  conservative: { label: 'Thận trọng', labelEn: 'Conservative', organicGrowth: 0.1, crFactor: 0.75, later: [0.04, 0.015], holdCosts: true },
  base: { label: 'Cơ sở', labelEn: 'Base', organicGrowth: 0.16, crFactor: 1, later: [0.05, 0.02] },
  optimistic: { label: 'Lạc quan', labelEn: 'Optimistic', organicGrowth: 0.2, crFactor: 1.25, later: [0.06, 0.025] },
};

export function project(scenarioKey, ue = unitEconomics()) {
  const s = SCENARIOS[scenarioKey];
  const months = [];
  let organic = ASSUMPTIONS.organicStart;
  let prevOrders = 0;
  let cumulative = -STARTUP.reduce((a, x) => a + x.vnd, 0);
  for (let m = 1; m <= 36; m++) {
    const year = Math.ceil(m / 12);
    const costYear = s.holdCosts ? 1 : year;
    if (m > 1) organic *= 1 + (m <= 12 ? s.organicGrowth : m <= 24 ? s.later[0] : s.later[1]);
    const ads = FIXED.find((f) => f.key === 'ads').y[costYear - 1];
    const paid = ads / ASSUMPTIONS.cpc;
    const visitors = Math.round(organic + paid);
    const cr = ASSUMPTIONS.crByMonth(Math.min(m, 7)) * s.crFactor;
    const repeat = Math.round(prevOrders * ASSUMPTIONS.repeatShare);
    const orders = Math.round(visitors * cr) + repeat;
    prevOrders = orders;
    const fixed = fixedAt(costYear);
    const revenue = orders * ue.merch;
    const profit = orders * ue.contribution - fixed;
    cumulative += profit;
    months.push({ m, year, visitors, cr, orders, repeat, revenue, contribution: orders * ue.contribution, fixed, profit, cumulative });
  }
  const bep = months.find((x) => x.profit >= 0)?.m ?? null;
  const payback = months.find((x) => x.cumulative >= 0)?.m ?? null;
  const yearly = [1, 2, 3].map((y) => {
    const rows = months.filter((r) => r.year === y);
    const total = (k) => rows.reduce((a, r) => a + r[k], 0);
    return {
      year: y,
      orders: total('orders'),
      visitors: total('visitors'),
      revenue: total('revenue'),
      contribution: total('contribution'),
      fixed: total('fixed'),
      profit: total('profit'),
      cumulative: rows.at(-1).cumulative,
    };
  });
  return { key: scenarioKey, label: s.label, labelEn: s.labelEn, months, yearly, bep, payback };
}

// ── Bảng (viết dạng Markdown rồi chuyển sang LaTeX bằng scripts/report/latex.mjs) ────────────────────────────────────────────────
// Mỗi chuỗi viết dạng t('tiếng Việt', 'English') để cùng một mô hình sinh ra bảng cho báo cáo tiếng Việt và tiếng Anh.
const CATEGORY_EN = { 'ca-phe': 'Coffee', tra: 'Tea', 'dung-cu': 'Brewing tools', qua: 'Gift boxes' };
const METHOD_EN = { card: 'Visa / Mastercard card', paypal: 'PayPal', wallet: 'Apple Pay / Google Pay', vietqr: 'VietQR (instant bank transfer)' };

export function buildFragments(lang = 'vi') {
  const EN = lang === 'en';
  const t = (vi, en) => (EN ? en : vi);
  const n = (v) => Math.round(v).toLocaleString(EN ? 'en-US' : 'vi-VN');
  const dec = (text) => (EN ? text : text.replace('.', ','));
  const tr = (v) => `${dec((v / 1e6).toFixed(1))}${t(' tr', 'M')}`;
  const pct = (v, d = 1) => `${dec((v * 100).toFixed(d))}%`;
  const dong = (v) => `${n(v)} ${t('₫', 'VND')}`;
  const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
  const months = (m) => t(`Tháng ${m}`, `Month ${m}`);
  const never = t('Chưa trong 36 tháng', 'Not within 36 months');

  const ue = unitEconomics();
  const proj = Object.fromEntries(Object.keys(SCENARIOS).map((k) => [k, project(k, ue)]));
  const base = proj.base;
  const startupTotal = STARTUP.reduce((a, x) => a + x.vnd, 0);
  const frag = {};

  frag['don-vi-kinh-te'] = table(
    [t('Khoản mục trên một đơn trung bình', 'Item per average order'), t('Số tiền (₫)', 'Amount (VND)'), t('Ghi chú', 'Note')],
    [
      [
        t('Doanh thu hàng hóa sau giảm giá', 'Merchandise revenue after discounts'),
        n(ue.merch),
        t(
          `${dec(ue.units.toFixed(2))} sản phẩm mỗi đơn, rổ hàng theo bộ dữ liệu mẫu`,
          `${ue.units.toFixed(2)} items per order, basket from the sample dataset`,
        ),
      ],
      [
        t('Giá vốn hàng bán', 'Cost of goods sold'),
        `−${n(ue.cogs)}`,
        t(`Biên lợi nhuận gộp ${pct(ue.grossMarginPct)}`, `Gross margin ${pct(ue.grossMarginPct)}`),
      ],
      [
        t('Phí thanh toán', 'Payment fees'),
        `−${n(ue.fees)}`,
        t('Tính bằng biểu phí của dự án theo từng phương thức và quốc gia', 'Computed with the project fee schedule per method and country'),
      ],
      [
        t('Chi phí vận chuyển ròng', 'Net shipping cost'),
        `−${n(ue.netShip)}`,
        t('Phí trả đơn vị vận chuyển trừ phí giao khách đã trả', 'Carrier fee minus the delivery fee the customer paid'),
      ],
      [t('Đóng gói', 'Packing'), `−${n(ue.packaging)}`, t('Túi, hộp, tem, thiệp', 'Bags, boxes, labels, cards')],
      [
        `**${t('Đóng góp trên một đơn', 'Contribution per order')}**`,
        `**${n(ue.contribution)}**`,
        t(`${pct(ue.contributionPct)} doanh thu hàng hóa`, `${pct(ue.contributionPct)} of merchandise revenue`),
      ],
    ],
  );

  frag['chi-phi-co-dinh'] = table(
    [t('Chi phí cố định mỗi tháng', 'Fixed cost per month'), t('Năm 1', 'Year 1'), t('Năm 2', 'Year 2'), t('Năm 3', 'Year 3'), t('Ghi chú', 'Note')],
    [
      ...FIXED.map((f) => [t(f.label, f.labelEn), n(f.y[0]), n(f.y[1]), n(f.y[2]), t(f.note, f.noteEn) || '–']),
      [`**${t('Tổng', 'Total')}**`, `**${n(fixedAt(1))}**`, `**${n(fixedAt(2))}**`, `**${n(fixedAt(3))}**`, ''],
    ],
  );

  frag['von-khoi-dong'] = table(
    [t('Khoản mục', 'Item'), t('Số tiền (₫)', 'Amount (VND)')],
    [...STARTUP.map((x) => [t(x.label, x.labelEn), n(x.vnd)]), [`**${t('Tổng vốn khởi động', 'Total start-up capital')}**`, `**${n(startupTotal)}**`]],
  );

  const bepOrders = Math.ceil(fixedAt(1) / ue.contribution);
  frag['bep'] = table(
    [t('Chỉ số', 'Metric'), t('Công thức', 'Formula'), t('Kết quả', 'Result')],
    [
      [
        t('Chi phí cố định năm 1 (mỗi tháng)', 'Year-1 fixed cost (per month)'),
        t('Tổng bảng chi phí cố định', 'Sum of the fixed-cost table'),
        dong(fixedAt(1)),
      ],
      [
        t('Đóng góp trên một đơn', 'Contribution per order'),
        t(
          'Doanh thu hàng hóa − giá vốn − phí thanh toán − vận chuyển ròng − đóng gói',
          'Merchandise revenue − cost of goods − payment fees − net shipping − packing',
        ),
        dong(ue.contribution),
      ],
      [
        `**${t('Điểm hòa vốn theo đơn', 'Break-even in orders')}**`,
        t('Chi phí cố định ÷ đóng góp một đơn', 'Fixed cost ÷ contribution per order'),
        `**${t(`${bepOrders} đơn mỗi tháng`, `${bepOrders} orders per month`)}**`,
      ],
      [
        t('Điểm hòa vốn theo doanh thu', 'Break-even in revenue'),
        t('Số đơn hòa vốn × doanh thu hàng hóa một đơn', 'Break-even orders × merchandise revenue per order'),
        t(`${dong(bepOrders * ue.merch)} mỗi tháng`, `${dong(bepOrders * ue.merch)} per month`),
      ],
      [
        t('Điểm hòa vốn theo ngày', 'Break-even per day'),
        t('Số đơn hòa vốn ÷ 30', 'Break-even orders ÷ 30'),
        t(`${dec((bepOrders / 30).toFixed(1))} đơn mỗi ngày`, `${(bepOrders / 30).toFixed(1)} orders per day`),
      ],
    ],
  );

  frag['du-bao-thang'] = table(
    [
      t('Tháng', 'Month'),
      t('Lượt truy cập', 'Visits'),
      t('Tỷ lệ chuyển đổi', 'Conversion rate'),
      t('Số đơn', 'Orders'),
      t('Doanh thu hàng hóa (₫)', 'Merchandise revenue (VND)'),
      t('Lợi nhuận tháng (₫)', 'Monthly profit (VND)'),
      t('Lũy kế (₫)', 'Cumulative (VND)'),
    ],
    base.months.slice(0, 12).map((r) => [r.m, n(r.visitors), pct(r.cr), r.orders, n(r.revenue), n(r.profit), n(r.cumulative)]),
  );

  frag['du-bao-nam'] = table(
    [
      t('Năm', 'Year'),
      t('Số đơn', 'Orders'),
      t('Doanh thu hàng hóa', 'Merchandise revenue'),
      t('Đóng góp', 'Contribution'),
      t('Chi phí cố định', 'Fixed cost'),
      t('Lợi nhuận', 'Profit'),
      t('Lũy kế sau vốn khởi động', 'Cumulative after start-up capital'),
    ],
    base.yearly.map((y) => [t(`Năm ${y.year}`, `Year ${y.year}`), n(y.orders), tr(y.revenue), tr(y.contribution), tr(y.fixed), tr(y.profit), tr(y.cumulative)]),
  );

  frag['kich-ban'] = table(
    [
      t('Kịch bản', 'Scenario'),
      t('Số đơn năm 1', 'Year-1 orders'),
      t('Doanh thu năm 1', 'Year-1 revenue'),
      t('Lợi nhuận năm 1', 'Year-1 profit'),
      t('Tháng đạt hòa vốn', 'Break-even month'),
      t('Tháng hoàn vốn', 'Payback month'),
      t('Lợi nhuận năm 3', 'Year-3 profit'),
    ],
    Object.values(proj).map((p) => [
      t(p.label, p.labelEn),
      n(p.yearly[0].orders),
      tr(p.yearly[0].revenue),
      tr(p.yearly[0].profit),
      p.bep ? months(p.bep) : never,
      p.payback ? months(p.payback) : never,
      tr(p.yearly[2].profit),
    ]),
  );

  // ROAS tính theo doanh thu hàng hóa, đặt cạnh đóng góp sau quảng cáo để thấy vì sao ROAS một mình dễ đánh lừa.
  // Coi toàn bộ đơn của khách mới là do quảng cáo (cách tính lạc quan, giống bảng CAC).
  frag['roas'] = table(
    [
      t('Tháng', 'Month'),
      t('Chi quảng cáo (₫)', 'Ad spend (VND)'),
      t('Đơn của khách mới', 'New-customer orders'),
      t('Doanh thu quy cho quảng cáo (₫)', 'Revenue attributed to ads (VND)'),
      'ROAS',
      t('Đóng góp sau quảng cáo (₫)', 'Contribution after ads (VND)'),
    ],
    [1, 3, 6, 12].map((m) => {
      const r = base.months[m - 1];
      const newOrders = Math.max(1, r.orders - r.repeat);
      const ads = FIXED.find((f) => f.key === 'ads').y[0];
      const revenue = newOrders * ue.merch;
      return [
        m,
        n(ads),
        newOrders,
        n(revenue),
        t(`${dec((revenue / ads).toFixed(1))} lần`, `${(revenue / ads).toFixed(1)}×`),
        n(newOrders * ue.contribution - ads),
      ];
    }),
  );

  frag['gia-dinh'] = table(
    [t('Giả định', 'Assumption'), t('Giá trị', 'Value'), t('Cơ sở', 'Basis')],
    [
      [
        t('Chi phí mỗi lượt truy cập từ quảng cáo', 'Cost per visit from advertising'),
        dong(ASSUMPTIONS.cpc),
        t(
          `Giả định nhóm, nằm trong khoảng 3.000 đến 5.000 ₫ của quảng cáo TikTok (${ref('ecomobi')}); cần đo lại sau chiến dịch thử`,
          `Team assumption within the VND 3,000 to 5,000 range of TikTok ads (${ref('ecomobi')}); to be re-measured after a pilot campaign`,
        ),
      ],
      [
        t('Lượt truy cập tự nhiên tháng đầu', 'Organic visits in month 1'),
        n(ASSUMPTIONS.organicStart),
        t('Giả định, tăng 16% mỗi tháng ở năm 1 (kịch bản cơ sở)', 'Assumption, growing 16% a month in year 1 (base case)'),
      ],
      [
        t('Tỷ lệ chuyển đổi', 'Conversion rate'),
        t('1,6% (tháng 1 đến 3), 2,0% (tháng 4 đến 6), 2,3% (từ tháng 7)', '1.6% (months 1 to 3), 2.0% (months 4 to 6), 2.3% (from month 7)'),
        t(
          `Giả định thận trọng quanh mức trung bình 1,92% của quảng cáo TikTok (${ref('lebesgue')}), tăng khi có đánh giá và khách quen`,
          `Conservative assumption around the 1.92% average of TikTok ads (${ref('lebesgue')}), rising with reviews and loyal customers`,
        ),
      ],
      [
        t('Khách cũ mua lại', 'Returning customers'),
        t(`${pct(ASSUMPTIONS.repeatShare, 0)} số đơn tháng trước`, `${pct(ASSUMPTIONS.repeatShare, 0)} of last month's orders`),
        t('Giả định, đo bằng chỉ số giữ chân', 'Assumption, measured by retention metrics'),
      ],
      [
        t('Phí đơn vị vận chuyển nội địa', 'Domestic carrier fee'),
        t(`${dong(ASSUMPTIONS.carrierDomestic)} một đơn`, `${dong(ASSUMPTIONS.carrierDomestic)} per order`),
        t(
          `Giả định, đối chiếu biểu phí công bố của ${ref('ghtk', 'GHTK')} (cùng tỉnh 16.500 đến 30.000 ₫, liên tỉnh 30.000 đến 40.000 ₫); cần báo giá thực tế`,
          `Assumption, cross-checked with the published ${ref('ghtk', 'GHTK')} rates (same province VND 16,500 to 30,000, inter-province VND 30,000 to 40,000); needs a real quote`,
        ),
      ],
      [
        t('Đóng gói', 'Packing'),
        t(`${dong(ASSUMPTIONS.packagingPerOrder)} một đơn`, `${dong(ASSUMPTIONS.packagingPerOrder)} per order`),
        t('Giả định', 'Assumption'),
      ],
      [
        t('Giá vốn từng sản phẩm', 'Cost of goods per product'),
        t('Xem catalog (costVnd)', 'See catalog (costVnd)'),
        t(
          `Giả định, ước theo tỷ lệ 36% đến 57% giá bán; riêng Robusta đối chiếu giá nhân xanh 95.000 ₫ mỗi kg (${ref('robustaGia', 'Báo Lào Cai')})`,
          `Assumption, estimated at 36% to 57% of price; Robusta is cross-checked against a green-bean price of VND 95,000 per kg (${ref('robustaGia', 'Báo Lào Cai')})`,
        ),
      ],
    ],
  );

  // Nguồn của từng số liệu (chương 11): mọi số trong báo cáo thuộc một trong bốn loại Công bố, Đối chiếu, Giả định, Tính.
  const fixed1 = fixedAt(1);
  frag['nguon-so-lieu'] = table(
    [t('Số liệu', 'Figure'), t('Giá trị trong dự án', 'Value in the project'), t('Loại', 'Kind'), t('Nguồn hoặc cơ sở', 'Source or basis')],
    figureRows({
      products: PRODUCTS,
      ue,
      fixedYear1: fixed1,
      shipAssumed: ASSUMPTIONS.carrierDomestic,
      shipSensitivity: Math.ceil(fixed1 / (ue.contribution - 7000)),
      lang,
    }),
  );

  const catName = (c) => t(c.name, CATEGORY_EN[c.id]);
  frag['bang-gia'] = table(
    [
      t('Nhóm', 'Category'),
      t('Sản phẩm', 'Product'),
      t('Giá bán (₫)', 'Price (VND)'),
      t('Giá vốn (₫)', 'Cost (VND)'),
      t('Lãi gộp (₫)', 'Gross profit (VND)'),
      t('Biên lãi gộp', 'Gross margin'),
    ],
    CATEGORIES.flatMap((c) =>
      PRODUCTS.filter((p) => p.category === c.id).map((p) => [
        catName(c),
        p.short,
        n(p.priceVnd),
        n(p.costVnd),
        n(p.priceVnd - p.costVnd),
        pct((p.priceVnd - p.costVnd) / p.priceVnd, 0),
      ]),
    ),
  );

  frag['bien-theo-nhom'] = table(
    [
      t('Nhóm hàng', 'Category'),
      t('Số sản phẩm', 'Products'),
      t('Giá bán trung bình (₫)', 'Average price (VND)'),
      t('Biên lãi gộp trung bình', 'Average gross margin'),
    ],
    CATEGORIES.map((c) => {
      const list = PRODUCTS.filter((p) => p.category === c.id);
      const avgPrice = list.reduce((a, p) => a + p.priceVnd, 0) / list.length;
      const margin = list.reduce((a, p) => a + (p.priceVnd - p.costVnd) / p.priceVnd, 0) / list.length;
      return [catName(c), list.length, n(avgPrice), pct(margin, 0)];
    }),
  );

  // Chi phí thu hút khách (CAC) và giá trị vòng đời 12 tháng, kịch bản cơ sở.
  const ltv = Math.round(ue.contribution * ASSUMPTIONS.ordersPerCustomer12m);
  frag['cac'] = table(
    [
      t('Tháng', 'Month'),
      t('Quảng cáo (₫)', 'Advertising (VND)'),
      t('Đơn của khách mới', 'New-customer orders'),
      t('CAC (₫)', 'CAC (VND)'),
      t('Giá trị 12 tháng một khách (₫)', '12-month value per customer (VND)'),
      t('LTV ÷ CAC', 'LTV ÷ CAC'),
    ],
    [1, 3, 6, 12].map((m) => {
      const r = base.months[m - 1];
      const newOrders = Math.max(1, r.orders - r.repeat);
      const ads = FIXED.find((f) => f.key === 'ads').y[0];
      const cac = Math.round(ads / newOrders);
      return [m, n(ads), newOrders, n(cac), n(ltv), dec((ltv / cac).toFixed(1))];
    }),
  );

  frag['tom-tat-so-lieu'] = table(
    [t('Chỉ số (kịch bản cơ sở)', 'Metric (base case)'), t('Giá trị', 'Value')],
    [
      [t('Vốn khởi động', 'Start-up capital'), dong(startupTotal)],
      [t('Giá bán trung bình một đơn (hàng hóa)', 'Average merchandise value per order'), dong(ue.merch)],
      [t('Biên lãi gộp', 'Gross margin'), pct(ue.grossMarginPct)],
      [
        t(
          'Đóng góp trên một đơn sau giá vốn, phí thanh toán, vận chuyển ròng và đóng gói',
          'Contribution per order after cost of goods, payment fees, net shipping and packing',
        ),
        dong(ue.contribution),
      ],
      [t('Chi phí cố định mỗi tháng năm 1', 'Fixed cost per month, year 1'), dong(fixedAt(1))],
      [
        t('Điểm hòa vốn', 'Break-even'),
        t(
          `${bepOrders} đơn mỗi tháng, khoảng ${dec((bepOrders / 30).toFixed(1))} đơn mỗi ngày`,
          `${bepOrders} orders per month, about ${(bepOrders / 30).toFixed(1)} orders per day`,
        ),
      ],
      [t('Tháng đầu tiên có lãi', 'First profitable month'), base.bep ? months(base.bep) : never],
      [t('Doanh thu hàng hóa năm 1, 2, 3', 'Merchandise revenue, years 1, 2, 3'), base.yearly.map((y) => tr(y.revenue)).join(', ')],
      [t('Lợi nhuận năm 1, 2, 3', 'Profit, years 1, 2, 3'), base.yearly.map((y) => tr(y.profit)).join(', ')],
    ],
  );

  // So sánh phí cho cùng một đơn 500.000 ₫ ở hai thị trường (trong nước và Hoa Kỳ).
  const sample = 500_000;
  const pair = (method, country) => computeFees({ method, country, grossSettleMinor: sample });
  // Đơn 500.000 ₫ giao trong nước. Cột cuối nói đường đi của tiền: PayPal tại Việt Nam luôn là giao dịch quốc tế.
  const route = {
    card: t('Mạng thẻ toàn cầu', 'Global card network'),
    wallet: t('Mạng thẻ toàn cầu', 'Global card network'),
    paypal: t('Quốc tế (USD, quy đổi về VND)', 'International (USD, converted to VND)'),
    vietqr: t('Nội địa (NAPAS)', 'Domestic (NAPAS)'),
  };
  frag['phi-phuong-thuc'] = table(
    [
      t('Phương thức', 'Method'),
      t('Phí cho đơn 500.000 ₫ (₫)', 'Fee for a VND 500,000 order (VND)'),
      t('Tỷ lệ', 'Rate'),
      t('Đường đi của tiền', 'Route of the money'),
    ],
    [
      ...Object.keys(METHODS).map((m) => {
        const f = pair(m, 'VN');
        return [t(METHODS[m].name.split(' (')[0], METHOD_EN[m].split(' (')[0]), n(f.totalFeeMinor), pct(f.feePct, 2), route[m]];
      }),
      // Để so sánh: thẻ do ngân hàng nước ngoài phát hành trả cho cửa hàng (hàng vẫn giao trong nước)
      (() => {
        const f = pair('card', 'US');
        return [
          t('Thẻ phát hành ở nước ngoài (để so sánh)', 'Card issued abroad (for comparison)'),
          n(f.totalFeeMinor),
          pct(f.feePct, 2),
          t('Mạng thẻ toàn cầu, kèm phụ phí xuyên biên giới', 'Global card network with a cross-border surcharge'),
        ];
      })(),
    ],
  );

  return { ue, proj, frag, startupTotal, bepOrders, ltv };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lang = process.argv.includes('en') ? 'en' : 'vi';
  const outDir = outDirFor(lang);
  mkdirSync(outDir, { recursive: true });
  const { ue, proj, frag, startupTotal, bepOrders } = buildFragments(lang);
  writeFileSync(
    join(outDir, 'tai-chinh.json'),
    JSON.stringify(
      {
        unitEconomics: ue,
        startupTotal,
        bepOrdersYear1: bepOrders,
        scenarios: Object.fromEntries(Object.entries(proj).map(([k, v]) => [k, { bep: v.bep, payback: v.payback, yearly: v.yearly }])),
      },
      null,
      2,
    ),
  );
  for (const [name, text] of Object.entries(frag))
    writeFileSync(join(outDir, `${name}.tex`), `% Sinh tự động bởi scripts/report/finance-model.mjs (${lang}), không sửa tay.\n${mdTableToTex(text)}\n`);
  console.log('Đơn kinh tế:', ue);
  console.log('BEP năm 1:', bepOrders, 'đơn/tháng');
  for (const p of Object.values(proj))
    console.log(
      p.label,
      'hòa vốn tháng',
      p.bep,
      'hoàn vốn tháng',
      p.payback,
      'năm 1:',
      p.yearly[0].orders,
      'đơn,',
      Math.round(p.yearly[0].profit / 1e6),
      'tr',
      '| năm 3:',
      Math.round(p.yearly[2].profit / 1e6),
      'tr',
    );
  console.log(`Đã ghi ${Object.keys(frag).length} đoạn vào ${outDir}`);
}
