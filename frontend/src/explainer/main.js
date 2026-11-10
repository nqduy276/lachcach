import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource-variable/noto-serif-display/index.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/demo.css';
import './styles/prose.css';
import './styles/pages.css';

import { h } from '../common/dom.js';
import { guillocheSeal } from '../common/guilloche.js';

const ROUTES = [
  { id: 'demo', path: '#/demo', label: 'Demo', load: () => import('./demo.js').then((m) => m.mountDemo) },
  { id: 'co-che', path: '#/co-che', label: 'Cơ chế', load: () => import('./learn.js').then((m) => m.mountLearn) },
  { id: 'phi', path: '#/phi', label: 'Phí và so sánh', load: () => import('./fees.js').then((m) => m.mountFees) },
  { id: 'so-do', path: '#/so-do', label: 'Sơ đồ', load: () => import('./diagrams.js').then((m) => m.mountDiagrams) },
];

const app = document.getElementById('app');
const main = h('main', { id: 'main', tabIndex: -1 });
const nav = h(
  'nav',
  { class: 'site-nav', 'aria-label': 'Chính' },
  ROUTES.map((r) => h('a', { href: r.path, dataset: { route: r.id } }, r.label)),
);

app.append(
  h(
    'header',
    { class: 'site-header' },
    h(
      'div',
      { class: 'site-header-inner' },
      h(
        'a',
        { class: 'brand', href: '#/demo', 'aria-label': 'Sau nút Thanh toán, về trang demo' },
        guillocheSeal('sau-nut-thanh-toan', { size: 40 }),
        h(
          'span',
          { class: 'brand-text' },
          h('span', { class: 'brand-name' }, 'Sau nút Thanh toán'),
          h('span', { class: 'brand-sub' }, 'Thanh toán điện tử đa quốc gia'),
        ),
      ),
      nav,
      h('a', { class: 'back-shop', href: './index.html' }, 'Về cửa hàng Lách Tách'),
    ),
  ),
  main,
  h(
    'footer',
    { class: 'site-footer' },
    h('p', null, 'Demo cho học phần Thương mại điện tử. Mọi giao dịch đều là mô phỏng: không có tiền thật, không có kết nối tới ngân hàng hay mạng thẻ.'),
  ),
);

let cleanup = null;
let token = 0;

async function render() {
  const hash = location.hash || '#/demo';
  const route = ROUTES.find((r) => hash === r.path || hash.startsWith(`${r.path}/`)) ?? ROUTES[0];
  const mine = ++token;

  for (const a of nav.querySelectorAll('a')) {
    if (a.dataset.route === route.id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }

  cleanup?.();
  cleanup = null;
  main.replaceChildren(h('p', { class: 'loading' }, 'Đang tải…'));

  const mount = await route.load();
  if (mine !== token) return;
  main.replaceChildren();
  const view = h('div', { class: `view view-${route.id}` });
  main.append(view);
  cleanup = mount(view, hash.slice(route.path.length + 1)) ?? null;
}

window.addEventListener('hashchange', () => {
  render().then(() => {
    // Chuyển sang mục khác thì về đầu trang; chuyển chương trong cùng mục do chính mục đó xử lý.
    if (!location.hash.startsWith('#/co-che/')) window.scrollTo({ top: 0 });
  });
});
render();
