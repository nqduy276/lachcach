// Tài khoản của khách: đăng nhập, tạo tài khoản, và khi đã đăng nhập thì hạng thành viên, mã giới thiệu, thông tin giao hàng
// và các đơn đã đặt (đọc từ cơ sở dữ liệu của máy chủ, nên đổi máy vẫn thấy). Ưu đãi cá nhân ở giỏ hàng chỉ áp dụng khi đã đăng nhập.
// Cần máy chủ; không có máy chủ thì trang báo tài khoản chưa dùng được.

import { fill, h } from '../../common/dom.js';
import { dateText, price } from '../logic/format.js';
import { accountStore } from '../state/account.js';
import { api } from '../state/api.js';
import { store } from '../state/store.js';
import { textField, toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';

export const title = 'Tài khoản';

const TIERS_TEXT = 'Thành viên Bạc (từ 1.000.000 ₫ đã mua) giảm 3%, Thành viên Vàng (từ 3.000.000 ₫) giảm 5% mỗi đơn.';
const FULFILLMENT = { packing: 'Đang chuẩn bị', shipped: 'Đã giao vận', delivered: 'Đã giao' };
const PAID = new Set(['AUTHORIZED', 'CAPTURED', 'SETTLED']);

/** Trang đích sau khi đăng nhập: chỉ nhận tên trang đơn giản, không nhận địa chỉ tùy ý. */
const nextHash = (query) => {
  const to = query.get('tiep') ?? '';
  return /^[a-z-]{2,30}$/.test(to) ? `#/${to}` : '#/tai-khoan';
};

export function mount(root, { query }) {
  const holder = h('section', { class: 'wrap account-page' });
  root.append(holder);

  let tab = query.get('dang-ky') === '1' ? 'register' : 'login';
  // Đến từ trang xác nhận đơn của khách vãng lai: điền sẵn email của đơn đó và mã đơn để nhận lại đơn vào tài khoản mới (email không đi qua đường dẫn).
  const claimId = query.get('don') ?? '';
  const claimOrder = store.get().orders.find((o) => o.id === claimId);
  const form = {
    email: claimOrder?.customer?.email ?? '',
    fullName: claimOrder?.customer?.fullName ?? '',
    password: '',
    claimOrderId: claimOrder ? claimId : '',
  };
  let error = '';
  let busy = false;
  let needsClaim = Boolean(form.claimOrderId);
  let orders = null; // null = chưa tải
  let profileError = '';
  let up = null; // máy chủ có chạy không (null = chưa biết)

  const bind = (key) => (e) => {
    form[key] = e.target.value;
  };

  // ── Chưa đăng nhập ────────────────────────────────────────────
  async function submitAuth(e) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    error = '';
    paint();
    try {
      if (tab === 'login') await accountStore.login(form.email.trim(), form.password);
      else
        await accountStore.register({
          email: form.email.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          claimOrderId: needsClaim ? form.claimOrderId.trim() : '',
        });
      form.password = '';
      toast(tab === 'login' ? 'Đã đăng nhập' : 'Đã tạo tài khoản');
      busy = false;
      const target = nextHash(query);
      if (target !== '#/tai-khoan') location.hash = target;
      else paint();
      return;
    } catch (err) {
      if (err.code === 'claim_required') needsClaim = true;
      error = err.status === 429 ? 'Bạn thử quá nhiều lần. Đợi vài phút rồi thử lại nhé.' : err.message;
    }
    busy = false;
    paint();
  }

  function authCard() {
    const login = tab === 'login';
    return h(
      'div',
      { class: 'auth-grid' },
      h(
        'form',
        { class: 'panel auth-card', onSubmit: submitAuth, novalidate: true },
        h(
          'div',
          { class: 'auth-tabs', role: 'tablist' },
          [
            ['login', 'Đăng nhập'],
            ['register', 'Tạo tài khoản'],
          ].map(([id, label]) =>
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                class: `auth-tab${tab === id ? ' is-on' : ''}`,
                'aria-selected': String(tab === id),
                onClick: () => {
                  tab = id;
                  error = '';
                  paint();
                },
              },
              label,
            ),
          ),
        ),
        error && h('div', { class: 'banner is-bad', role: 'alert' }, icon('info', { size: 20 }), h('p', null, error)),
        !login && textField('fullName', 'Họ và tên', { value: form.fullName, autocomplete: 'name', onInput: bind('fullName') }),
        textField('email', 'Email', { value: form.email, type: 'email', autocomplete: login ? 'username' : 'email', onInput: bind('email') }),
        textField('password', 'Mật khẩu', {
          value: form.password,
          type: 'password',
          autocomplete: login ? 'current-password' : 'new-password',
          hint: login ? undefined : 'Ít nhất 8 ký tự.',
          onInput: bind('password'),
        }),
        !login &&
          needsClaim &&
          textField('claimOrderId', 'Mã một đơn bạn đã đặt bằng email này', {
            value: form.claimOrderId,
            hint: 'Dạng ORD-XXXXXX, có trong trang xác nhận đơn. Dùng để nhận lại các đơn cũ khi bạn đã mua mà chưa có tài khoản.',
            onInput: bind('claimOrderId'),
          }),
        h(
          'button',
          { type: 'submit', class: 'btn btn-primary btn-lg btn-block', disabled: busy },
          busy ? 'Đang xử lý...' : login ? 'Đăng nhập' : 'Tạo tài khoản',
        ),
      ),
      h(
        'aside',
        { class: 'panel auth-perks' },
        h('h2', null, 'Có tài khoản thì được gì?'),
        h(
          'ul',
          { class: 'perk-list' },
          h('li', null, icon('tag', { size: 20 }), h('span', null, h('strong', null, 'Chào bạn mới: '), 'đơn đầu tiên giảm 5%, tối đa 50.000 ₫.')),
          h('li', null, icon('sparkle', { size: 20 }), h('span', null, h('strong', null, 'Hạng thành viên: '), TIERS_TEXT)),
          h(
            'li',
            null,
            icon('gift', { size: 20 }),
            h('span', null, h('strong', null, 'Giới thiệu bạn bè: '), 'mỗi bạn mua lần đầu qua liên kết của bạn được giảm 30.000 ₫.'),
          ),
          h(
            'li',
            null,
            icon('box', { size: 20 }),
            h('span', null, h('strong', null, 'Đơn hàng ở mọi nơi: '), 'xem lại đơn và thông tin giao hàng trên bất kỳ máy nào.'),
          ),
        ),
      ),
    );
  }

  // ── Đã đăng nhập ──────────────────────────────────────────────
  async function loadOrders() {
    try {
      orders = (await api.account.orders()).orders;
    } catch {
      orders = [];
    }
    if (accountStore.get()) paint();
  }

  function tierCard(a) {
    const span = a.next ? a.spendVnd + a.next.remainingVnd : a.spendVnd;
    const pct = a.next ? Math.min(100, Math.round((a.spendVnd / span) * 100)) : 100;
    return h(
      'section',
      { class: 'panel tier-card' },
      h('p', { class: 'eyebrow' }, 'Hạng thành viên'),
      h('h2', null, a.tier.label),
      h('p', null, a.tier.rate ? `Giảm ${Math.round(a.tier.rate * 100)}% mỗi đơn (tối đa 100.000 ₫).` : 'Mua đủ 1.000.000 ₫ để lên Thành viên Bạc.'),
      h(
        'div',
        { class: 'tier-bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Tiến độ lên hạng kế tiếp' },
        h('span', { style: { width: `${pct}%` } }),
      ),
      h(
        'p',
        { class: 'small muted' },
        a.next
          ? `Đã mua ${price(a.spendVnd, 'VN')}. Còn ${price(a.next.remainingVnd, 'VN')} để lên ${a.next.label}, giảm ${Math.round(a.next.rate * 100)}% mỗi đơn.`
          : `Đã mua ${price(a.spendVnd, 'VN')}. Bạn đang ở hạng cao nhất.`,
      ),
      a.orders === 0 && h('p', { class: 'small' }, h('strong', null, 'Đơn đầu tiên của bạn được giảm 5%'), ' (tối đa 50.000 ₫), áp dụng tự động ở giỏ hàng.'),
    );
  }

  function referralCard(a) {
    const link = api.shareUrl('ca-phe-robusta', a.referralCode);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(link);
        toast('Đã sao chép liên kết giới thiệu');
      } catch {
        toast(link);
      }
    };
    return h(
      'section',
      { class: 'panel referral' },
      h('h2', null, 'Giới thiệu bạn bè'),
      h(
        'p',
        { class: 'small' },
        'Bạn bè mua lần đầu qua liên kết của bạn (và đăng nhập khi mua) được giảm 30.000 ₫. Mã của bạn: ',
        h('strong', { class: 'num' }, a.referralCode),
      ),
      h('p', { class: 'small muted' }, `Đã giới thiệu thành công: ${a.referrals} người.`),
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', onClick: copy }, 'Sao chép liên kết'),
        navigator.share &&
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              onClick: () =>
                navigator
                  .share({ title: 'Lách Tách', text: 'Cà phê rang xay, trà sao tay. Dùng liên kết này để được giảm 30.000 ₫ cho đơn đầu tiên.', url: link })
                  .catch(() => {}),
            },
            'Chia sẻ',
          ),
      ),
    );
  }

  function profileCard(a) {
    const values = { fullName: a.fullName, phone: a.phone, address: a.address, city: a.city };
    return h(
      'form',
      {
        class: 'panel',
        novalidate: true,
        onSubmit: async (e) => {
          e.preventDefault();
          profileError = '';
          try {
            await accountStore.saveProfile(values);
            toast('Đã lưu thông tin giao hàng');
          } catch (err) {
            profileError = err.message;
            paint();
          }
        },
      },
      h('h2', null, 'Thông tin giao hàng'),
      h('p', { class: 'small muted' }, `Email đăng nhập: ${a.email}. Thông tin dưới đây được điền sẵn ở bước thanh toán.`),
      profileError && h('div', { class: 'banner is-bad', role: 'alert' }, icon('info', { size: 20 }), h('p', null, profileError)),
      h(
        'div',
        { class: 'field-row' },
        textField('p-name', 'Họ và tên', {
          value: values.fullName,
          autocomplete: 'name',
          onInput: (e) => {
            values.fullName = e.target.value;
          },
        }),
        textField('p-phone', 'Số điện thoại', {
          value: values.phone,
          type: 'tel',
          autocomplete: 'tel',
          onInput: (e) => {
            values.phone = e.target.value;
          },
        }),
      ),
      textField('p-address', 'Địa chỉ nhận hàng', {
        value: values.address,
        autocomplete: 'street-address',
        onInput: (e) => {
          values.address = e.target.value;
        },
      }),
      textField('p-city', 'Thành phố hoặc tỉnh', {
        value: values.city,
        autocomplete: 'address-level2',
        onInput: (e) => {
          values.city = e.target.value;
        },
      }),
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Lưu thông tin')),
    );
  }

  function ordersCard() {
    return h(
      'section',
      { class: 'panel' },
      h('h2', null, 'Đơn hàng của tôi'),
      orders === null
        ? h('p', { class: 'muted' }, 'Đang tải...')
        : orders.length
          ? h(
              'ul',
              { class: 'order-list' },
              orders.map((o) =>
                h(
                  'li',
                  null,
                  h(
                    'a',
                    { class: 'order-card', href: `#/don-hang/${o.id}` },
                    h('div', null, h('p', { class: 'order-id num' }, o.id), h('p', { class: 'muted small' }, dateText(o.createdAt))),
                    h('p', { class: 'order-items' }, o.items.map((i) => `${i.qty} x ${i.name}`).join(', ')),
                    h(
                      'div',
                      { class: 'order-meta' },
                      h(
                        'span',
                        { class: `chip-state ${PAID.has(o.payment.state) ? 'is-ok' : 'is-bad'}` },
                        PAID.has(o.payment.state) ? (FULFILLMENT[o.fulfillment] ?? o.fulfillment) : 'Chưa thanh toán',
                      ),
                      h('strong', { class: 'num' }, price(o.totalVnd, 'VN')),
                    ),
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Bạn chưa có đơn nào. ', h('a', { href: '#/cua-hang' }, 'Xem cửa hàng')),
    );
  }

  function dashboard(a) {
    return h(
      'div',
      { class: 'account-dash' },
      h(
        'header',
        { class: 'account-head' },
        h('div', null, h('p', { class: 'eyebrow' }, 'Tài khoản'), h('h1', null, `Xin chào${a.fullName ? `, ${a.fullName}` : ''}`)),
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet',
            onClick: async () => {
              await accountStore.logout();
              orders = null;
              toast('Đã đăng xuất');
              paint();
            },
          },
          'Đăng xuất',
        ),
      ),
      h(
        'div',
        { class: 'account-grid' },
        h('div', { class: 'account-col' }, tierCard(a), referralCard(a), profileCard(a)),
        h('div', { class: 'account-col' }, ordersCard()),
      ),
    );
  }

  function paint() {
    if (up === false) return;
    const a = accountStore.get();
    if (!accountStore.isReady()) return fill(holder, h('p', { class: 'muted' }, 'Đang kiểm tra đăng nhập...'));
    fill(
      holder,
      a
        ? dashboard(a)
        : h(
            'div',
            null,
            h('header', { class: 'account-head' }, h('div', null, h('p', { class: 'eyebrow' }, 'Tài khoản'), h('h1', null, 'Đăng nhập hoặc tạo tài khoản'))),
            authCard(),
          ),
    );
    if (a && orders === null) loadOrders();
  }

  (async () => {
    up = await api.available();
    if (!up) {
      fill(
        holder,
        h(
          'div',
          { class: 'empty-state' },
          icon('info', { size: 48, stroke: 1.4 }),
          h('h1', null, 'Tài khoản tạm thời chưa dùng được'),
          h('p', null, 'Cửa hàng vẫn mua được bình thường, chỉ chưa đăng nhập được lúc này. Bạn quay lại sau ít phút nhé.'),
          h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng'),
        ),
      );
      return;
    }
    paint();
  })();

  return accountStore.subscribe(() => {
    if (!accountStore.get()) orders = null;
    paint();
  });
}
