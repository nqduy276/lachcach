// Khu quản trị của Lách Tách: tổng quan bán hàng (dashboard), quản lý sản phẩm và quản lý đơn hàng.
// Không có trong thanh điều hướng của khách; người trình bày vào qua Hậu trường.
// Mọi dữ liệu nằm trong trình duyệt (localStorage), nên không có đăng nhập thật: xem ghi chú bảo mật trên trang.

import { breakEven, flattenOrders, rangeStart, sampleData, summarize } from '#shared/commerce/analytics.js';
import { events } from '#shared/commerce/events.js';
import { CATEGORIES, categoryById } from '#shared/data/catalog.js';
import { METHODS } from '#shared/data/methods.js';

import { markSvg } from '../../common/brand.js';
import { fill, fromHtml, h } from '../../common/dom.js';
import { ART_IDS, artSvg } from '../art/art.js';
import { dateText, vndText } from '../logic/format.js';
import { isLiveOrder } from '../logic/live-status.js';
import { customerPaymentLabel, orderControls, runControl } from '../logic/orderTools.js';
import { api } from '../state/api.js';
import { catalog, slugify } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { barList, funnel, lineChart, shortVnd } from '../ui/charts.js';
import { toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { photoUrl, productPhotos } from '../ui/product-media.js';
import { auditTab, liveOrdersTable, messagesTab, photosEditor, reviewsTab, settingsTab } from './admin-live.js';

export const title = 'Quản trị';

const TABS = [
  ['', 'Tổng quan', 'chart'],
  ['san-pham', 'Sản phẩm', 'tag'],
  ['don-hang', 'Đơn hàng', 'box'],
];
// Chỉ có khi đã đăng nhập vào máy chủ: cần cơ sở dữ liệu thật.
const SERVER_TABS = [
  ['cua-hang', 'Cửa hàng', 'shield'],
  ['tin-nhan', 'Tin nhắn', 'chat'],
  ['danh-gia', 'Đánh giá', 'sparkle'],
  ['nhat-ky', 'Nhật ký', 'clock'],
];
const tabsNow = () => (server.on ? [...TABS, ...SERVER_TABS] : TABS);

const view = { days: 30, sample: null };

// ── Kết nối máy chủ ───────────────────────────────────────────────
// Khi máy chủ chạy và quản trị viên đã đăng nhập (mật khẩu ADMIN_PASSWORD của máy chủ), mọi số liệu, đơn hàng và sản phẩm đọc/ghi
// trong cơ sở dữ liệu thật; không có máy chủ thì trang dùng dữ liệu trong trình duyệt như trước.
const server = { on: false, data: null };
let repaintCurrent = null;

const loadServer = async () => {
  server.data = await api.admin.data();
};
const loadProducts = async () => {
  const { products } = await api.admin.products();
  catalog.applyRemote(products);
};
const reloadAll = async () => {
  await loadServer();
  await loadProducts();
  repaintCurrent?.();
};

/** Sửa sản phẩm: ghi vào cơ sở dữ liệu khi đã đăng nhập, ngược lại ghi vào danh mục trong trình duyệt. */
const productOps = {
  repaint: null,
  async run(call) {
    try {
      await call();
      await loadProducts();
    } catch (error) {
      toast(error.message);
    }
    this.repaint?.();
  },
  update(id, patch) {
    return server.on ? this.run(() => api.admin.saveProduct(id, patch)) : catalog.update(id, patch);
  },
  add(product) {
    if (!server.on) return catalog.add(product);
    return this.run(() => api.admin.addProduct({ ...product, id: slugify(product.name) || `san-pham-${Date.now()}` }));
  },
  remove(id) {
    return server.on ? this.run(() => api.admin.removeProduct(id)) : catalog.remove(id);
  },
};

/** Thao tác trên đơn (giao hàng, thu tiền, quyết toán): qua máy chủ khi đã đăng nhập. */
function controlOrder(order, id) {
  if (!server.on) {
    runControl(order, id);
    toast(`Đã cập nhật đơn ${order.id}`);
    return;
  }
  api.admin
    .orderAction(order.id, id)
    .then(() => reloadAll())
    .then(() => toast(`Đã cập nhật đơn ${order.id}`))
    .catch((error) => toast(error.message));
}

async function startServerSession(gate, rerender) {
  if (!(await api.available())) return;
  const form = () => {
    const input = h('input', { type: 'password', name: 'password', id: 'admin-pass', autocomplete: 'current-password', placeholder: 'Mật khẩu quản trị' });
    const msg = h('p', { class: 'small', role: 'alert' });
    return h(
      'form',
      {
        class: 'admin-login',
        onSubmit: async (e) => {
          e.preventDefault();
          msg.textContent = '';
          try {
            await api.admin.login(input.value);
            await enter();
          } catch (error) {
            msg.textContent = error.message;
          }
        },
      },
      h('label', { htmlFor: 'admin-pass' }, 'Máy chủ đang chạy. Đăng nhập để dùng cơ sở dữ liệu thật (đơn hàng và khách hàng của mọi người):'),
      h('div', { class: 'promo-row' }, input, h('button', { class: 'btn btn-primary btn-small', type: 'submit' }, 'Đăng nhập')),
      msg,
    );
  };
  const paintGate = () => {
    document.getElementById('admin-local-note')?.toggleAttribute('hidden', server.on);
    fill(
      gate,
      server.on
        ? h(
            'div',
            { class: 'banner admin-note' },
            icon('check-circle', { size: 20 }),
            h('p', null, 'Đã đăng nhập: số liệu, đơn hàng, khách hàng và sản phẩm đang đọc từ cơ sở dữ liệu của máy chủ.'),
            h(
              'button',
              {
                class: 'btn btn-quiet btn-small',
                type: 'button',
                onClick: async () => {
                  await api.admin.logout().catch(() => {});
                  server.on = false;
                  server.data = null;
                  catalog.applyRemote(null);
                  paintGate();
                  rerender();
                },
              },
              'Đăng xuất',
            ),
          )
        : form(),
    );
  };
  async function enter() {
    await loadServer();
    await loadProducts();
    server.on = true;
    paintGate();
    rerender();
  }
  if (api.admin.hasToken()) {
    try {
      await enter();
      return;
    } catch {
      await api.admin.logout().catch(() => {});
    }
  }
  paintGate();
}

/** Nút nạp và xóa dữ liệu mẫu trong cơ sở dữ liệu (thay công tắc dữ liệu mẫu của bản trong trình duyệt). */
function demoControls() {
  const run = async (call, done) => {
    try {
      const r = await call();
      await reloadAll();
      toast(done(r));
    } catch (error) {
      toast(error.message);
    }
  };
  return h(
    'div',
    { class: 'admin-toolbar-actions' },
    h(
      'button',
      {
        type: 'button',
        class: 'btn btn-quiet btn-small',
        onClick: () =>
          run(
            () => api.admin.seedDemo(),
            (r) => `Đã nạp ${r.orders} đơn mẫu của ${r.customers} khách`,
          ),
      },
      'Nạp dữ liệu mẫu 90 ngày',
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'btn btn-quiet btn-small',
        onClick: () =>
          run(
            () => api.admin.clearDemo(),
            (r) => `Đã xóa ${r.orders} đơn mẫu`,
          ),
      },
      'Xóa dữ liệu mẫu',
    ),
  );
}

/** Khách hàng từ cơ sở dữ liệu: số khách, khách quay lại, hạng thành viên, khách chi nhiều nhất và lượt chia sẻ. */
function customersPanel({ customers, shares }) {
  const buyers = customers.filter((c) => c.orders > 0);
  const tiers = { vang: 0, bac: 0, 'thanh-vien': 0 };
  for (const c of buyers) tiers[c.spendVnd >= 3_000_000 ? 'vang' : c.spendVnd >= 1_000_000 ? 'bac' : 'thanh-vien'] += 1;
  return h(
    'section',
    { class: 'panel admin-panel' },
    h('h2', null, 'Khách hàng'),
    h(
      'p',
      { class: 'muted small' },
      `${customers.length} khách trong cơ sở dữ liệu, ${buyers.length} đã mua, ${buyers.filter((c) => c.orders > 1).length} mua từ hai đơn. Hạng: Vàng ${tiers.vang}, Bạc ${tiers.bac}, Thành viên ${tiers['thanh-vien']}.${shares.length ? ` Lượt chia sẻ: ${shares.map((x) => `${x.channel} ${x.n}`).join(', ')}.` : ''}`,
    ),
    buyers.length
      ? h(
          'div',
          { class: 'table-wrap', tabIndex: 0 },
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                ['Khách', 'Thành phố', 'Đơn', 'Tổng chi'].map((t) => h('th', { scope: 'col' }, t)),
              ),
            ),
            h(
              'tbody',
              null,
              buyers
                .slice(0, 6)
                .map((c) =>
                  h(
                    'tr',
                    null,
                    h('th', { scope: 'row' }, c.fullName || c.email, c.sample ? h('span', { class: 'muted small' }, ' (mẫu)') : null),
                    h('td', null, c.city || '–'),
                    h('td', { class: 'num' }, c.orders),
                    h('td', { class: 'num' }, vndText(c.spendVnd)),
                  ),
                ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'Chưa có khách nào đã mua.'),
    h(
      'p',
      { class: 'small' },
      h('a', { href: api.feedUrl('facebook.csv') }, 'Tải danh mục CSV cho TikTok Shop và Facebook Shop'),
      ' · ',
      h('a', { href: api.feedUrl('products.json'), target: '_blank', rel: 'noopener' }, 'Danh mục JSON'),
    ),
  );
}
const pct = (v, digits = 1) => `${(v * 100).toFixed(digits).replace('.', ',')}%`;
const FULFILLMENT_LABELS = { packing: 'Đang chuẩn bị', shipped: 'Đã gửi đi', delivered: 'Đã giao' };

// ── Khung ─────────────────────────────────────────────────────────
export function mount(root, { segments }) {
  const tab = segments[0] ?? '';
  const body = h('div', { class: 'admin-body' });
  let stop = null;

  const nav = h('nav', { class: 'admin-tabs', 'aria-label': 'Quản trị' });
  const paintNav = () =>
    fill(
      nav,
      tabsNow().map(([id, label, ic]) =>
        h('a', { href: `#/quan-tri${id ? `/${id}` : ''}`, 'aria-current': id === tab ? 'page' : null }, icon(ic, { size: 18 }), label),
      ),
    );
  paintNav();
  const mark = h('span', { class: 'admin-mark' });
  mark.innerHTML = markSvg({ size: 30 });
  root.append(
    h(
      'section',
      { class: 'wrap admin' },
      h(
        'header',
        { class: 'admin-head' },
        h('div', { class: 'admin-title' }, mark, h('div', null, h('h1', null, 'Quản trị Lách Tách'), h('p', null, 'Tổng quan bán hàng, sản phẩm và đơn hàng'))),
        h('a', { class: 'btn btn-quiet btn-small', href: '#/' }, 'Về cửa hàng'),
      ),
      h(
        'div',
        { class: 'banner admin-note', id: 'admin-local-note' },
        icon('shield', { size: 20 }),
        h(
          'p',
          null,
          'Khu vực dành cho quản trị viên. Khi có máy chủ, đăng nhập bên dưới để dùng cơ sở dữ liệu thật. Không có máy chủ thì trang chạy hoàn toàn trong trình duyệt và chưa có đăng nhập thật; khi đưa lên mạng, khu này cần xác thực và phân quyền ở máy chủ.',
        ),
      ),
      nav,
      body,
    ),
  );

  const gate = h('div', { class: 'admin-gate' });
  nav.before(gate);
  const renderTab = () => {
    stop?.();
    paintNav();
    if (tab === 'san-pham') stop = productsTab(body);
    else if (tab === 'don-hang') stop = ordersTab(body);
    else if (server.on && tab === 'cua-hang') stop = settingsTab(body);
    else if (server.on && tab === 'tin-nhan') stop = messagesTab(body);
    else if (server.on && tab === 'danh-gia') stop = reviewsTab(body);
    else if (server.on && tab === 'nhat-ky') stop = auditTab(body);
    else stop = overviewTab(body);
  };
  renderTab();
  startServerSession(gate, renderTab);
  return () => {
    stop?.();
    repaintCurrent = null;
  };
}

// ── Tổng quan ─────────────────────────────────────────────────────
function overviewTab(body) {
  const realPaid = store.get().orders.length;
  view.sample ??= realPaid < 3;
  const today = new Date();
  const sample = sampleData({ products: catalog.all(), today });

  function dataset() {
    if (server.on) return { orders: flattenOrders(server.data.orders), events: server.data.events };
    const real = flattenOrders(store.get().orders);
    if (!view.sample) return { orders: real, events: events.days() };
    const mergedEvents = { ...sample.events };
    for (const [k, v] of Object.entries(events.days()))
      mergedEvents[k] = Object.fromEntries(['view', 'cart', 'checkout', 'paid', 'failed'].map((n) => [n, (mergedEvents[k]?.[n] ?? 0) + (v[n] ?? 0)]));
    return { orders: [...sample.orders, ...real], events: mergedEvents };
  }

  function paint() {
    const { orders, events: ev } = dataset();
    const products = catalog.all();
    const s = summarize({ orders, events: ev, products, from: rangeStart(view.days, today), to: today });

    const controls = h(
      'div',
      { class: 'admin-controls' },
      h(
        'label',
        { class: 'sort' },
        h('span', null, 'Khoảng thời gian'),
        h(
          'select',
          {
            onChange: (e) => {
              view.days = Number(e.target.value);
              paint();
            },
          },
          [7, 30, 90].map((d) => h('option', { value: d, selected: d === view.days }, `${d} ngày gần nhất`)),
        ),
      ),
      server.on
        ? demoControls()
        : h(
            'label',
            { class: 'switch' },
            h('input', {
              type: 'checkbox',
              checked: view.sample,
              onChange: (e) => {
                view.sample = e.target.checked;
                paint();
              },
            }),
            h('span', null, 'Thêm dữ liệu mẫu 90 ngày'),
          ),
    );
    const sampleNote =
      !server.on &&
      view.sample &&
      h(
        'p',
        { class: 'muted small' },
        'Đang hiển thị cả dữ liệu mẫu (sinh ngẫu nhiên có hạt giống cố định) để thấy dashboard khi cửa hàng còn ít đơn. Tắt công tắc để chỉ xem đơn thật của bạn.',
      );

    const kpi = (label, value, note, ic) =>
      h(
        'li',
        { class: 'kpi ic-host' },
        h('span', { class: 'kpi-ic' }, icon(ic, { size: 22, stroke: 1.6 })),
        h('p', { class: 'kpi-label' }, label),
        h('p', { class: 'kpi-value num' }, value),
        h('p', { class: 'kpi-note' }, note),
      );
    const kpis = h(
      'ul',
      { class: 'kpis' },
      kpi('Doanh thu', vndText(s.grossVnd), `${s.orders} đơn, ${s.units} sản phẩm`, 'chart'),
      kpi('Giá trị đơn trung bình', vndText(s.aovVnd), 'Đã gồm phí giao hàng', 'bag'),
      kpi('Tỷ lệ chuyển đổi', pct(s.conversion), `${s.funnel.paid} đơn trên ${s.funnel.view.toLocaleString('vi-VN')} lượt xem`, 'sparkle'),
      kpi('Thanh toán thành công', pct(s.paymentSuccess), `${s.funnel.failed} lần thất bại`, 'check-circle'),
      kpi('Phí thanh toán', pct(s.feePct, 2), `${vndText(s.feesVnd)} trong kỳ`, 'card'),
      kpi('Lợi nhuận đóng góp', vndText(s.contributionVnd), `${pct(s.contributionPct, 0)} doanh thu hàng hóa, sau giá vốn và phí thanh toán`, 'flame'),
    );

    const revenue = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Doanh thu theo ngày'),
      lineChart(
        s.byDay.map((d) => ({ label: d.date.slice(8) + '/' + d.date.slice(5, 7), value: d.revenueVnd })),
        { format: vndText, axis: shortVnd, caption: 'Doanh thu từng ngày trong khoảng đã chọn' },
      ),
    );

    const funnelPanel = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Từ lượt xem tới đơn hàng'),
      funnel([
        { label: 'Xem sản phẩm', value: s.funnel.view },
        { label: 'Thêm vào giỏ', value: s.funnel.cart },
        { label: 'Vào thanh toán', value: s.funnel.checkout },
        { label: 'Thanh toán xong', value: s.funnel.paid },
      ]),
    );

    const methods = Object.entries(s.byMethod).sort((a, b) => b[1].orders - a[1].orders);
    const methodPanel = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Phương thức thanh toán'),
      methods.length
        ? h(
            'div',
            { class: 'table-wrap', tabIndex: 0 },
            h(
              'table',
              null,
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  ['Phương thức', 'Đơn', 'Tỷ trọng', 'Phí / giá trị đơn'].map((t) => h('th', { scope: 'col' }, t)),
                ),
              ),
              h(
                'tbody',
                null,
                methods.map(([id, m]) =>
                  h(
                    'tr',
                    null,
                    h('th', { scope: 'row' }, METHODS[id]?.name.split(' (')[0] ?? id),
                    h('td', { class: 'num' }, m.orders),
                    h('td', { class: 'num' }, pct(m.orders / s.orders, 0)),
                    h('td', { class: 'num' }, pct(m.feesVnd / m.revenueVnd, 2)),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Chưa có đơn nào trong khoảng này.'),
    );

    const top = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Sản phẩm bán chạy'),
      s.topProducts.length
        ? barList(s.topProducts.map((p) => ({ label: p.name, value: p.revenueVnd, text: `${p.qty} sp · ${shortVnd(p.revenueVnd)}` })))
        : h('p', { class: 'muted' }, 'Chưa có đơn nào trong khoảng này.'),
    );
    const cities = Object.entries(s.byCity).sort((a, b) => b[1].revenueVnd - a[1].revenueVnd);
    const geo = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Khách ở thành phố nào'),
      cities.length
        ? barList(
            cities.map(([city, c]) => ({ label: city, value: c.revenueVnd, text: `${c.orders} đơn · ${shortVnd(c.revenueVnd)}`, color: 'var(--cherry)' })),
          )
        : h('p', { class: 'muted' }, 'Chưa có đơn nào trong khoảng này.'),
    );

    fill(
      body,
      controls,
      sampleNote,
      kpis,
      revenue,
      h('div', { class: 'admin-two' }, funnelPanel, methodPanel),
      h('div', { class: 'admin-two' }, top, geo),
      server.on && customersPanel(server.data),
      insights(s, methods),
      breakEvenPanel(s),
    );
  }

  paint();
  repaintCurrent = paint;
  return store.subscribe(() => {
    if (!view.sample && !server.on) paint();
  });
}

/** Nhận xét tự động: biến số liệu thành việc nên làm. Mỗi câu nêu con số và hành động đi kèm. */
function insights(s, methods) {
  const out = [];
  const fee = methods.filter(([, m]) => m.orders >= 3).map(([id, m]) => [id, m.feesVnd / m.revenueVnd, m.orders]);
  if (fee.length > 1) {
    const worst = [...fee].sort((a, b) => b[1] - a[1])[0];
    const best = [...fee].sort((a, b) => a[1] - b[1])[0];
    out.push([
      'card',
      `${METHODS[worst[0]].name.split(' (')[0]} có phí cao nhất: ${pct(worst[1], 2)} giá trị đơn, trong khi ${METHODS[best[0]].name.split(' (')[0]} chỉ ${pct(best[1], 2)}.`,
      'Đặt phương thức rẻ nhất lên đầu danh sách chọn cho khách phù hợp, hoặc khuyến khích bằng ưu đãi nhỏ, để giảm chi phí thanh toán.',
    ]);
  }
  const f = s.funnel;
  if (f.view && f.cart && f.checkout) {
    const drops = [
      ['xem sản phẩm', 'thêm vào giỏ', 1 - f.cart / f.view],
      ['thêm vào giỏ', 'vào thanh toán', 1 - f.checkout / f.cart],
      ['vào thanh toán', 'thanh toán xong', f.checkout ? 1 - f.paid / f.checkout : 0],
    ].sort((a, b) => b[2] - a[2])[0];
    out.push([
      'sparkle',
      `Khách rời đi nhiều nhất ở bước từ ${drops[0]} sang ${drops[1]} (mất ${pct(drops[2], 0)}).`,
      drops[1] === 'vào thanh toán'
        ? 'Hiện phí giao hàng sớm trong giỏ, nhắc ngưỡng miễn phí giao để tăng giá trị đơn.'
        : drops[1] === 'thanh toán xong'
          ? 'Rút gọn biểu mẫu thanh toán, lưu thông tin giao hàng cho lần sau.'
          : 'Thêm nhãn gu, ảnh và công thức pha ở trang sản phẩm để khách dễ quyết định.',
    ]);
  }
  if (s.paymentSuccess < 0.95 && s.funnel.failed > 0)
    out.push([
      'shield',
      `Có ${pct(1 - s.paymentSuccess, 1)} lần thanh toán thất bại.`,
      'Kiểm tra mã lỗi từ chối thường gặp và đưa thêm phương thức dự phòng ngay trên màn hình báo lỗi.',
    ]);
  if (s.topProducts[0])
    out.push([
      'bean',
      `${s.topProducts[0].name} đang dẫn đầu doanh thu (${shortVnd(s.topProducts[0].revenueVnd)}).`,
      'Giữ tồn kho đủ cho món này và gợi ý mua kèm dụng cụ pha để tăng giá trị đơn.',
    ]);
  return h(
    'section',
    { class: 'panel admin-panel' },
    h('h2', null, 'Nhận xét từ số liệu'),
    out.length
      ? h(
          'ul',
          { class: 'insights' },
          out.map(([ic, text, todo]) =>
            h(
              'li',
              { class: 'ic-host' },
              h('span', { class: 'kpi-ic' }, icon(ic, { size: 20, stroke: 1.6 })),
              h('div', null, h('p', null, text), h('p', { class: 'muted small' }, `Việc nên làm: ${todo}`)),
            ),
          ),
        )
      : h('p', { class: 'muted' }, 'Chưa đủ số liệu để nhận xét. Hãy bật dữ liệu mẫu hoặc đặt thêm vài đơn.'),
  );
}

/** Điểm hòa vốn theo tháng từ số liệu thật của kỳ đang xem; chi phí cố định (mặc định bằng năm 1 trong scripts/report/finance-model.mjs) có thể chỉnh. */
function breakEvenPanel(s) {
  const input = h('input', { type: 'number', min: 0, step: 1_000_000, value: 39_000_000, 'aria-label': 'Chi phí cố định mỗi tháng (đồng)' });
  const out = h('p', { class: 'be-out', 'aria-live': 'polite' });
  const perOrder = s.orders ? s.contributionVnd / s.orders : 0;
  const update = () => {
    const fixed = Math.max(0, Number(input.value) || 0);
    const be = breakEven({ fixedCostVnd: fixed, contributionPerOrderVnd: perOrder });
    fill(
      out,
      perOrder > 0
        ? [
            h('strong', { class: 'num' }, `${be.orders} đơn mỗi tháng`),
            ` để hòa vốn, tức khoảng ${(be.orders / 30).toFixed(1).replace('.', ',')} đơn mỗi ngày. Mỗi đơn đóng góp trung bình ${vndText(Math.round(perOrder))} sau giá vốn và phí thanh toán.`,
          ]
        : 'Chưa có đơn để tính đóng góp trên mỗi đơn.',
    );
  };
  input.addEventListener('input', update);
  update();
  return h(
    'section',
    { class: 'panel admin-panel' },
    h('h2', null, 'Điểm hòa vốn (BEP)'),
    h(
      'p',
      { class: 'muted' },
      'Số đơn mỗi tháng cần có để bù chi phí cố định (lương, thuê kho, công cụ, quảng cáo nền). Chi phí cố định là giả định, bạn có thể đổi.',
    ),
    h('label', { class: 'be-field' }, h('span', null, 'Chi phí cố định mỗi tháng (₫)'), input),
    out,
  );
}

// ── Sản phẩm ──────────────────────────────────────────────────────
function productsTab(body) {
  const dialog = h('dialog', { class: 'admin-dialog', 'aria-label': 'Sản phẩm' });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  const tbody = h('tbody');
  const count = h('p', { class: 'muted small', 'aria-live': 'polite' });

  const marginOf = (p) => (p.priceVnd ? (p.priceVnd - (p.costVnd ?? 0)) / p.priceVnd : 0);

  function paintRows() {
    const list = catalog.all();
    count.textContent = `${list.length} sản phẩm, ${list.filter((p) => p.active).length} đang bán.`;
    tbody.replaceChildren(
      ...list.map((p) => {
        const art = h('span', { class: 'mini-art', style: { '--tint': categoryById(p.category)?.tint ?? '#eee' } });
        const photo = productPhotos(p)[0];
        if (photo) art.append(h('img', { src: photoUrl(photo.src), alt: '', width: 44, height: 44, loading: 'lazy', class: 'mini-photo' }));
        else art.append(fromHtml(artSvg(p.art, '')));
        const stockCls = p.stock <= 0 ? 'is-bad' : p.stock <= 10 ? 'is-warn' : '';
        return h(
          'tr',
          { class: p.active ? '' : 'is-off' },
          h(
            'td',
            null,
            h(
              'div',
              { class: 'ad-prod' },
              art,
              h('div', null, h('strong', null, p.short), h('p', { class: 'muted small' }, p.sku ? `${p.sku} · ${p.id}` : p.id)),
            ),
          ),
          h('td', null, categoryById(p.category)?.name ?? p.category),
          h('td', { class: 'num' }, vndText(p.priceVnd)),
          h('td', { class: 'num' }, p.costVnd ? vndText(p.costVnd) : '–'),
          h('td', { class: 'num' }, p.costVnd ? pct(marginOf(p), 0) : '–'),
          h('td', null, h('span', { class: `chip-state ${stockCls}` }, p.stock)),
          h(
            'td',
            null,
            h(
              'label',
              { class: 'switch switch-sm' },
              h('input', {
                type: 'checkbox',
                checked: p.active,
                'aria-label': `Đang bán ${p.short}`,
                onChange: (e) => {
                  productOps.update(p.id, { active: e.target.checked });
                  paintRows();
                },
              }),
              h('span', null, p.active ? 'Đang bán' : 'Đã ẩn'),
            ),
          ),
          h(
            'td',
            { class: 'ad-actions' },
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Sửa ${p.short}`, onClick: () => openForm(p) }, icon('edit', { size: 18 })),
            h(
              'button',
              {
                type: 'button',
                class: 'icon-btn',
                'aria-label': `Xóa ${p.short}`,
                onClick: () => {
                  if (confirm(`Xóa "${p.short}" khỏi cửa hàng?`)) {
                    productOps.remove(p.id);
                    paintRows();
                    toast('Đã xóa sản phẩm');
                  }
                },
              },
              icon('trash', { size: 18 }),
            ),
          ),
        );
      }),
    );
  }

  function openForm(existing) {
    const p = existing ?? {
      name: '',
      short: '',
      category: 'ca-phe',
      priceVnd: 100_000,
      costVnd: 50_000,
      stock: 20,
      active: true,
      featured: false,
      badge: '',
      art: ART_IDS[0],
      origin: '',
      blurb: '',
      description: '',
    };
    const errors = h('p', { class: 'field-error', role: 'alert' });
    const field = (name, label, props = {}) =>
      h('div', { class: 'field' }, h('label', { htmlFor: `f-${name}` }, label), h('input', { id: `f-${name}`, name, value: p[name] ?? '', ...props }));
    const area = (name, label, rows = 3) =>
      h('div', { class: 'field' }, h('label', { htmlFor: `f-${name}` }, label), h('textarea', { id: `f-${name}`, name, rows }, p[name] ?? ''));
    const select = (name, label, options, value) =>
      h(
        'div',
        { class: 'field' },
        h('label', { htmlFor: `f-${name}` }, label),
        h(
          'select',
          { id: `f-${name}`, name },
          options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)),
        ),
      );
    const photos = server.on ? photosEditor(p.photos, p.name) : null;
    const preview = h('div', { class: 'ad-preview' });
    const paintPreview = (art) => {
      preview.replaceChildren(fromHtml(artSvg(art, '')));
    };
    paintPreview(p.art);

    const form = h(
      'form',
      {
        class: 'admin-form',
        novalidate: true,
        onSubmit: (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(form).entries());
          const price = Number(data.priceVnd);
          const cost = Number(data.costVnd);
          const stock = Number(data.stock);
          const problems = [];
          if (!data.name.trim()) problems.push('Nhập tên sản phẩm.');
          if (!Number.isInteger(price) || price <= 0) problems.push('Giá bán phải là số nguyên dương.');
          if (!Number.isInteger(cost) || cost < 0 || cost >= price) problems.push('Giá vốn phải nhỏ hơn giá bán.');
          if (!Number.isInteger(stock) || stock < 0) problems.push('Tồn kho phải là số nguyên từ 0.');
          if (problems.length) {
            errors.textContent = problems.join(' ');
            return;
          }
          const next = {
            name: data.name.trim(),
            short: data.short.trim() || data.name.trim(),
            spec: data.spec.trim(),
            category: data.category,
            priceVnd: price,
            costVnd: cost,
            stock,
            origin: data.origin.trim(),
            blurb: data.blurb.trim(),
            description: data.description.trim(),
            art: data.art,
            badge: data.badge,
            featured: data.featured === 'on',
            active: data.active === 'on',
            ...(photos ? { photos: photos.value(), sku: data.sku.trim() } : {}),
          };
          if (existing) productOps.update(existing.id, next);
          else productOps.add(next);
          dialog.close();
          paintRows();
          toast(existing ? 'Đã lưu thay đổi' : 'Đã thêm sản phẩm');
        },
      },
      h('h2', null, existing ? 'Sửa sản phẩm' : 'Thêm sản phẩm'),
      h(
        'div',
        { class: 'admin-form-grid' },
        field('name', 'Tên sản phẩm', { required: true, maxLength: 120 }),
        field('short', 'Tên ngắn', { maxLength: 40 }),
        ...(server.on ? [field('sku', 'Mã sản phẩm (SKU)', { maxLength: 30 })] : []),
        field('spec', 'Quy cách (hiện cạnh tên)', { maxLength: 60 }),
        select(
          'category',
          'Nhóm hàng',
          CATEGORIES.map((c) => [c.id, c.name]),
          p.category,
        ),
        field('priceVnd', 'Giá bán (₫)', { type: 'number', min: 1000, step: 1000 }),
        field('costVnd', 'Giá vốn (₫)', { type: 'number', min: 0, step: 1000 }),
        field('stock', 'Tồn kho', { type: 'number', min: 0, step: 1 }),
        field('origin', 'Xuất xứ', { maxLength: 80 }),
        select(
          'badge',
          'Nhãn',
          [
            ['', 'Không'],
            ['Bán chạy', 'Bán chạy'],
            ['Mới', 'Mới'],
            ['Quà tặng', 'Quà tặng'],
          ],
          p.badge ?? '',
        ),
      ),
      area('blurb', 'Giới thiệu ngắn', 2),
      area('description', 'Mô tả', 4),
      photos?.el,
      h(
        'div',
        { class: 'admin-art' },
        h(
          'div',
          { class: 'field' },
          h('label', { htmlFor: 'f-art' }, 'Hình minh họa'),
          h(
            'select',
            { id: 'f-art', name: 'art', onChange: (e) => paintPreview(e.target.value) },
            ART_IDS.map((id) => h('option', { value: id, selected: id === p.art }, id)),
          ),
        ),
        preview,
      ),
      h(
        'div',
        { class: 'admin-checks' },
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', name: 'active', checked: p.active }), h('span', null, 'Đang bán')),
        h(
          'label',
          { class: 'switch' },
          h('input', { type: 'checkbox', name: 'featured', checked: Boolean(p.featured) }),
          h('span', null, 'Hiện ở mục "Được chọn nhiều"'),
        ),
      ),
      errors,
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => dialog.close() }, 'Hủy'),
        h('button', { type: 'submit', class: 'btn btn-primary' }, existing ? 'Lưu thay đổi' : 'Thêm sản phẩm'),
      ),
    );
    fill(dialog, form);
    dialog.showModal();
    form.querySelector('input')?.focus();
  }

  productOps.repaint = paintRows;
  repaintCurrent = paintRows;
  paintRows();
  fill(
    body,
    h(
      'div',
      { class: 'admin-toolbar' },
      count,
      h(
        'div',
        { class: 'admin-toolbar-actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet btn-small',
            onClick: () => {
              if (confirm('Đặt lại toàn bộ sản phẩm về dữ liệu gốc? Các thay đổi của bạn sẽ mất.')) {
                catalog.reset();
                paintRows();
                toast('Đã đặt lại về dữ liệu gốc');
              }
            },
          },
          'Đặt lại dữ liệu gốc',
        ),
        h(
          'button',
          { type: 'button', class: 'btn btn-primary btn-small', onClick: () => openForm(null) },
          icon('plus', { size: 16, stroke: 2.4 }),
          'Thêm sản phẩm',
        ),
      ),
    ),
    h(
      'div',
      { class: 'table-wrap admin-table', tabIndex: 0, role: 'region', 'aria-label': 'Bảng sản phẩm' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            ['Sản phẩm', 'Nhóm', 'Giá bán', 'Giá vốn', 'Biên lợi nhuận', 'Tồn kho', 'Trạng thái', ''].map((t) => h('th', { scope: 'col' }, t)),
          ),
        ),
        tbody,
      ),
    ),
    dialog,
  );
  return () => {
    dialog.close?.();
    productOps.repaint = null;
  };
}

// ── Đơn hàng ──────────────────────────────────────────────────────
function ordersTab(body) {
  // Cửa hàng bán thật: bảng đơn thật với đủ việc cần làm (nhận tiền, giao vận, hủy, ghi chú, in phiếu).
  if (server.on && storefront.isLive()) {
    const paintLive = () => fill(body, liveOrdersTable(server.data.orders.filter(isLiveOrder), reloadAll));
    paintLive();
    repaintCurrent = paintLive;
    return () => {};
  }
  function paint() {
    const orders = server.on ? server.data.orders : store.get().orders;
    fill(
      body,
      orders.length
        ? [
            h('p', { class: 'muted small' }, `${orders.length} đơn gần nhất. Giao hàng và quyết toán là việc của cửa hàng sau khi khách đã thanh toán.`),
            h(
              'div',
              { class: 'table-wrap admin-table', tabIndex: 0, role: 'region', 'aria-label': 'Bảng đơn hàng' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    ['Mã đơn', 'Thời gian', 'Khách', 'Sản phẩm', 'Tổng', 'Thanh toán', 'Giao hàng', 'Thao tác'].map((t) => h('th', { scope: 'col' }, t)),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  orders.map((o) => {
                    const controls = orderControls(o);
                    const bad = o.payment.state === 'FAILED' || o.payment.state === 'CANCELLED';
                    return h(
                      'tr',
                      null,
                      h('th', { scope: 'row' }, h('a', { href: `#/don-hang/${o.id}`, class: 'num' }, o.id)),
                      h('td', null, dateText(o.createdAt)),
                      h('td', null, o.customer?.fullName || '–', h('p', { class: 'muted small' }, o.customer?.city || 'Việt Nam')),
                      h('td', null, o.items.map((i) => `${i.qty} x ${i.name}`).join(', ')),
                      h('td', { class: 'num' }, vndText(o.pricing.totalVnd)),
                      h(
                        'td',
                        null,
                        h('span', { class: `chip-state ${bad ? 'is-bad' : 'is-ok'}` }, customerPaymentLabel(o.payment.state)),
                        h('p', { class: 'muted small' }, METHODS[o.payment.method]?.name.split(' (')[0]),
                      ),
                      h('td', null, FULFILLMENT_LABELS[o.fulfillment] ?? o.fulfillment),
                      h(
                        'td',
                        { class: 'ad-actions-col' },
                        controls.length
                          ? controls.map((c) =>
                              h(
                                'button',
                                { type: 'button', class: `btn btn-small ${c.primary ? 'btn-primary' : 'btn-quiet'}`, onClick: () => controlOrder(o, c.id) },
                                c.label,
                              ),
                            )
                          : h('span', { class: 'muted small' }, 'Không còn việc'),
                      ),
                    );
                  }),
                ),
              ),
            ),
          ]
        : h(
            'div',
            { class: 'empty-state' },
            icon('box', { size: 56, stroke: 1.3 }),
            h('h2', null, 'Chưa có đơn nào'),
            h('p', null, 'Hãy đặt thử một đơn ở cửa hàng: đơn sẽ hiện ở đây để bạn xác nhận giao hàng và quyết toán.'),
            h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng'),
          ),
    );
  }
  paint();
  repaintCurrent = paint;
  return store.subscribe(() => {
    if (!server.on) paint();
  });
}
