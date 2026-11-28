import './styles/fonts.css';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/noto-serif-display/wght.css';
import '@fontsource-variable/noto-serif-display/wght-italic.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/chrome.css';
import './styles/home.css';
import './styles/photos.css';
import './styles/store.css';
import './styles/server.css';
import './styles/catalog.css';
import './styles/checkout.css';
import './styles/backstage.css';
import './styles/admin.css';
import './styles/brand.css';
import './styles/art.css';
import './styles/icons.css';
import './styles/motion.css';
import './styles/intro.css';
import './styles/backdrop.css';
import './styles/skin.css';

import { h } from '../common/dom.js';
import { initBackdrop } from './ui/backdrop.js';
import { mountChrome } from './ui/layout.js';
import { playIntro } from './ui/intro.js';
import { countUpWithin, initMotion, revealWithin, withTransition } from './ui/motion.js';
import { accountStore } from './state/account.js';
import { api } from './state/api.js';
import { catalog } from './state/catalog-store.js';
import { storefront } from './state/storefront.js';
import { setEventSink } from '#shared/commerce/events.js';
import { store } from './state/store.js';
import { mountChat } from './ui/chat.js';

// Mỗi trang là một module export mount(root, { segments, query }) và có thể trả về hàm dọn dẹp.
const ROUTES = {
  '': () => import('./pages/home.js'),
  'cua-hang': () => import('./pages/catalog.js'),
  'san-pham': () => import('./pages/product.js'),
  'gio-hang': () => import('./pages/cart.js'),
  'thanh-toan': () => import('./pages/checkout.js'),
  'don-hang': () => import('./pages/orders.js'),
  'yeu-thich': () => import('./pages/wishlist.js'),
  'gioi-thieu': () => import('./pages/info.js').then((m) => ({ mount: m.mountAbout, title: 'Câu chuyện' })),
  'thanh-toan-giao-hang': () => import('./pages/info.js').then((m) => ({ mount: m.mountHelp, title: 'Thanh toán và giao hàng' })),
  'chinh-sach': () => import('./pages/policy.js'),
  'lien-he': () => import('./pages/contact.js'),
  'chon-gu': () => import('./pages/quiz.js'),
  'quan-tri': () => import('./pages/admin.js'),
  'nhan-dien': () => import('./pages/brand.js'),
  'tai-khoan': () => import('./pages/account.js'),
};

playIntro(); // trước khi vẽ trang để hero không lóe lên trước màn mở đầu
const app = document.getElementById('app');
const main = h('main', { id: 'main', tabIndex: -1 });
mountChrome(app, main);
startServerFeatures();
initMotion();
initBackdrop();

/** Các tính năng cần máy chủ: bật khi /api/health trả lời, bỏ qua im lặng khi chạy ở hosting tĩnh. */
async function startServerFeatures() {
  api.captureRef();
  if (!(await api.available())) return;
  setEventSink((name, count) => api.event(name, count).catch(() => {}));
  document.documentElement.dataset.server = 'on'; // đầu trang hiện nút tài khoản khi có máy chủ
  const modeBefore = storefront.get().mode;
  await storefront.load();
  if (storefront.get().mode !== modeBefore) render({ keepScroll: true }); // cửa hàng bán thật: vẽ lại trang đang mở theo chế độ thật
  await accountStore.init();
  try {
    const { products } = await api.products();
    if (catalog.applyRemote(products)) render({ keepScroll: true });
  } catch {
    // giữ danh mục trong trình duyệt
  }
  mountChat(app);
}

let cleanup = null;
let token = 0;
let lastCountry = store.get().country;

function parse() {
  const [path, query = ''] = (location.hash || '#/').slice(1).split('?');
  return { segments: path.split('/').filter(Boolean), query: new URLSearchParams(query) };
}

let firstRender = true;

async function render({ keepScroll = false } = {}) {
  const { segments, query } = parse();
  const mine = ++token;
  cleanup?.();
  cleanup = null;

  const load = ROUTES[segments[0] ?? ''];
  const page = load ? await load() : null;
  if (mine !== token) return;

  // Chuyển trang bằng View Transitions: trang cũ mờ đi, trang mới trượt vào, ô sản phẩm vừa bấm bay thành ảnh lớn.
  const swap = () => {
    main.replaceChildren();
    if (!page) {
      main.append(
        h(
          'section',
          { class: 'wrap empty-page' },
          h('h1', null, 'Không tìm thấy trang'),
          h('p', null, 'Đường dẫn này không tồn tại.'),
          h('a', { class: 'btn btn-primary', href: '#/' }, 'Về trang chủ'),
        ),
      );
      return;
    }
    const root = h('div', { class: 'page' });
    main.append(root);
    cleanup = page.mount(root, { segments: segments.slice(1), query }) ?? null;
    document.title = page.title ? `${page.title} | Lách Tách` : 'Lách Tách: cà phê rang xay, trà sao tay, theo mẻ nhỏ';
    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
    revealWithin(root);
    countUpWithin(root);
  };

  if (firstRender || keepScroll) await Promise.resolve(swap());
  else await withTransition(swap);
  firstRender = false;
}

window.addEventListener('hashchange', () => render());
// Đổi nước giao hàng thì giá hiển thị và phí giao đổi theo, nên vẽ lại trang hiện tại.
store.subscribe((state) => {
  if (state.country !== lastCountry) {
    lastCountry = state.country;
    render({ keepScroll: true });
  }
});
render();
