// Đơn hàng của khách: danh sách và chi tiết, như một cửa hàng bình thường. Khách chỉ thấy đã thanh toán hay chưa
// và đơn đang ở đâu. Phần thanh toán chạy thế nào (ủy quyền, capture, quyết toán) nằm ở Hậu trường.

import { COUNTRIES } from '#shared/data/countries.js';
import { METHODS } from '#shared/data/methods.js';

import { markSvg } from '../../common/brand.js';
import { fill, h } from '../../common/dom.js';
import { dateText, price } from '../logic/format.js';
import { isLiveOrder } from '../logic/live-status.js';
import { customerPaymentLabel } from '../logic/orderTools.js';
import { api } from '../state/api.js';
import { backstage } from '../state/backstage-state.js';
import { productById } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { miniArt } from '../ui/layout.js';
import { liveChip, mountLiveDetail } from './live-order.js';

export const title = 'Đơn hàng';

/** Khối "Giới thiệu bạn bè" trên trang đặt hàng thành công: mã của khách và nút chia sẻ liên kết có mã đó. */
function referralPanel(order) {
  const code = order.account.referralCode;
  const link = api.shareUrl('ca-phe-robusta', code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Đã sao chép liên kết giới thiệu');
    } catch {
      toast(link);
    }
  };
  const share = () =>
    navigator
      .share?.({ title: 'Lách Tách', text: 'Cà phê rang xay, trà sao tay. Dùng liên kết này để được giảm 30.000 ₫ cho đơn đầu tiên.', url: link })
      .catch(() => {});
  return h(
    'section',
    { class: 'panel referral' },
    h('h2', null, 'Giới thiệu bạn bè'),
    h('p', { class: 'small' }, 'Bạn bè mua lần đầu qua liên kết của bạn được giảm 30.000 ₫. Mã của bạn: ', h('strong', { class: 'num' }, code)),
    order.account.tier &&
      h(
        'p',
        { class: 'small muted' },
        `Hạng hiện tại: ${order.account.tier.label}${order.account.next ? `. Mua thêm ${price(order.account.next.remainingVnd, 'VN')} để lên ${order.account.next.label}.` : '.'}`,
      ),
    h(
      'div',
      { class: 'actions' },
      h('button', { type: 'button', class: 'btn btn-quiet', onClick: copy }, 'Sao chép liên kết'),
      navigator.share && h('button', { type: 'button', class: 'btn btn-primary', onClick: share }, 'Chia sẻ'),
    ),
  );
}

/** Khách vãng lai vừa đặt xong: mời tạo tài khoản bằng chính đơn này để đơn và ưu đãi theo hạng được lưu lại. */
function guestPanel(order) {
  return h(
    'section',
    { class: 'panel referral' },
    h('h2', null, 'Lưu đơn này vào tài khoản'),
    h(
      'p',
      { class: 'small' },
      'Tạo tài khoản bằng email vừa dùng để xem lại đơn trên mọi máy, tích lũy lên hạng thành viên và nhận mã giới thiệu bạn bè. Lần mua sau bạn được ưu đãi theo hạng.',
    ),
    h(
      'div',
      { class: 'actions' },
      h('a', { class: 'btn btn-primary', href: `#/tai-khoan?dang-ky=1&don=${encodeURIComponent(order.id)}` }, 'Tạo tài khoản'),
      h('a', { class: 'btn btn-quiet', href: '#/tai-khoan' }, 'Đã có tài khoản'),
    ),
  );
}

const FULFILLMENT = ['packing', 'shipped', 'delivered'];
const FULFILLMENT_LABELS = { packing: 'Đang chuẩn bị hàng', shipped: 'Đã giao cho đơn vị vận chuyển', delivered: 'Đã giao' };

/** Con dấu xác nhận đơn: logo Lách Tách trong vòng tròn nét đứt, đóng xuống khi trang hiện ra. */
function orderSeal() {
  const el = h('span', { class: 'seal', role: 'img', 'aria-label': 'Đã nhận đơn' });
  el.innerHTML = markSvg({ size: 64 });
  return el;
}

const paidChip = (state) => h('span', { class: `chip-state ${state === 'FAILED' || state === 'CANCELLED' ? 'is-bad' : 'is-ok'}` }, customerPaymentLabel(state));

/** "Visa •••• 4242", "PayPal", "Apple Pay / Google Pay", "VietQR": đủ để khách nhận ra mình đã trả bằng gì. */
function methodLine(order) {
  const { method, ctx } = order.payment;
  if (method === 'card') return `${ctx.network?.label ?? 'Thẻ'} •••• ${ctx.card?.last4 ?? ''}`;
  return METHODS[method]?.name ?? method;
}

// ── Danh sách ─────────────────────────────────────────────────────
function mountList(root) {
  const holder = h('section', { class: 'wrap orders' });
  root.append(holder);
  const orders = store.get().orders;
  holder.append(
    h('h1', null, 'Đơn hàng của tôi'),
    orders.length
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
                h('p', { class: 'order-items' }, o.items.map((i) => `${i.qty} x ${productById(i.id)?.short ?? i.name}`).join(', ')),
                h(
                  'div',
                  { class: 'order-meta' },
                  isLiveOrder(o) ? liveChip(o) : paidChip(o.payment.state),
                  h('strong', { class: 'num' }, price(o.pricing.totalVnd, o.country)),
                ),
              ),
            ),
          ),
        )
      : h(
          'div',
          { class: 'empty-state' },
          icon('box', { size: 56, stroke: 1.3 }),
          h('h2', null, 'Bạn chưa có đơn hàng nào'),
          h('p', null, 'Đơn hàng bạn đặt sẽ hiện ở đây, kèm trạng thái giao hàng.'),
          h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng'),
        ),
  );
}

// ── Chi tiết ──────────────────────────────────────────────────────
function timeline(current) {
  const idx = FULFILLMENT.indexOf(current);
  const labels = ['Đã đặt hàng', 'Đang chuẩn bị', 'Đã giao vận', 'Đã giao'];
  const reached = [true, true, idx >= 1, idx >= 2];
  return h(
    'ol',
    { class: 'timeline' },
    labels.map((label, i) =>
      h(
        'li',
        { class: reached[i] ? 'is-done' : '', 'aria-current': reached[i] && !reached[i + 1] ? 'step' : null },
        h('span', { class: 'tl-dot', 'aria-hidden': 'true' }, reached[i] ? icon('check', { size: 14, stroke: 3 }) : null),
        label,
      ),
    ),
  );
}

function mountDetail(root, id, isNew) {
  const holder = h('section', { class: 'wrap order-page' });
  root.append(holder);
  let lastFulfillment = null;

  const paint = () => {
    const order = store.get().orders.find((o) => o.id === id);
    if (!order) {
      fill(
        holder,
        h(
          'div',
          { class: 'empty-state' },
          h('h1', null, 'Không tìm thấy đơn hàng'),
          h('p', null, `Không có đơn ${id} trong trình duyệt này.`),
          h('a', { class: 'btn btn-primary', href: '#/don-hang' }, 'Về danh sách đơn hàng'),
        ),
      );
      return;
    }
    const { payment } = order;
    const changed = lastFulfillment !== null && lastFulfillment !== order.fulfillment;
    lastFulfillment = order.fulfillment;

    fill(
      holder,
      isNew
        ? h(
            'header',
            { class: 'order-hero' },
            orderSeal(),
            h(
              'div',
              null,
              h('h1', null, 'Đặt hàng thành công'),
              h(
                'p',
                null,
                `Cảm ơn ${order.customer.fullName || 'bạn'}. Đơn ${order.id} đã được thanh toán, xác nhận sẽ gửi tới ${order.customer.email || 'email của bạn'}.`,
              ),
              h('p', { class: 'muted small' }, `Dự kiến giao ${order.shipping.window}.`),
            ),
          )
        : h(
            'header',
            { class: 'order-top' },
            h('p', null, h('a', { href: '#/don-hang' }, 'Tất cả đơn hàng')),
            h('h1', null, 'Đơn ', h('span', { class: 'num' }, order.id)),
            h('p', { class: 'muted' }, dateText(order.createdAt)),
          ),
      h(
        'div',
        { class: 'order-grid' },
        h(
          'div',
          { class: 'order-main' },
          h(
            'section',
            { class: `panel${changed ? ' is-updated' : ''}` },
            h('h2', null, 'Giao hàng'),
            timeline(order.fulfillment),
            h('p', { class: 'muted small' }, `${FULFILLMENT_LABELS[order.fulfillment]}. Dự kiến ${order.shipping.window} (${order.shipping.label}).`),
          ),
          h(
            'section',
            { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h2', null, 'Thanh toán'), paidChip(payment.state)),
            h(
              'dl',
              { class: 'facts' },
              h('div', null, h('dt', null, 'Phương thức'), h('dd', null, methodLine(order))),
              h('div', null, h('dt', null, 'Số tiền'), h('dd', { class: 'num' }, price(order.pricing.totalVnd, order.country))),
              h('div', null, h('dt', null, 'Thời gian'), h('dd', null, dateText(order.createdAt))),
            ),
            h(
              'button',
              { type: 'button', class: 'link-btn behind presenter-only', onClick: () => backstage.open('order') },
              'Xem hậu trường thanh toán của đơn này',
            ),
          ),
          h(
            'section',
            { class: 'panel' },
            h('h2', null, 'Sản phẩm'),
            h(
              'ul',
              { class: 'summary-lines' },
              order.items.map((i) => {
                const p = productById(i.id);
                return h(
                  'li',
                  null,
                  h('span', { class: 'thumb', 'aria-hidden': 'true' }, p && miniArt(p), h('span', { class: 'qty-badge num' }, i.qty)),
                  h('div', null, h('p', { class: 'line-name' }, i.name), i.variant && h('p', { class: 'muted small' }, i.variant)),
                  h('p', { class: 'num' }, price(i.priceVnd * i.qty, order.country)),
                );
              }),
            ),
          ),
        ),
        h(
          'aside',
          { class: 'summary' },
          h('h2', null, 'Tổng kết'),
          h(
            'dl',
            { class: 'totals' },
            h('div', null, h('dt', null, 'Tạm tính'), h('dd', { class: 'num' }, price(order.pricing.subtotalVnd, order.country))),
            ...(order.pricing.personal ?? []).map((o) =>
              h('div', { class: 'is-discount' }, h('dt', null, o.label), h('dd', { class: 'num' }, `−${price(o.vnd, order.country)}`)),
            ),
            order.pricing.discountVnd > 0 &&
              h(
                'div',
                { class: 'is-discount' },
                h('dt', null, `Giảm giá (${order.pricing.promo})`),
                h('dd', { class: 'num' }, `−${price(order.pricing.discountVnd, order.country)}`),
              ),
            h(
              'div',
              null,
              h('dt', null, 'Vận chuyển'),
              h('dd', { class: 'num' }, order.pricing.shippingVnd === 0 ? 'Miễn phí' : price(order.pricing.shippingVnd, order.country)),
            ),
            h('div', { class: 'is-total' }, h('dt', null, 'Tổng cộng'), h('dd', { class: 'num' }, price(order.pricing.totalVnd, order.country))),
          ),
          isNew && order.account?.referralCode && referralPanel(order),
          isNew && order.account?.loggedIn === false && guestPanel(order),
          h('h3', null, 'Giao tới'),
          h(
            'address',
            null,
            h('strong', null, order.customer.fullName),
            h('br'),
            order.customer.address,
            h('br'),
            [order.customer.city, order.customer.postal].filter(Boolean).join(' '),
            h('br'),
            COUNTRIES[order.country].name,
            h('br'),
            h('span', { class: 'muted' }, order.customer.phone),
          ),
          h('a', { class: 'btn btn-quiet btn-block', href: '#/cua-hang' }, 'Tiếp tục mua sắm'),
        ),
      ),
    );
  };

  paint();
  return store.subscribe(paint);
}

export function mount(root, { segments, query }) {
  if (segments[0]) {
    // Khi bán thật, mọi đơn mới (và đơn mở từ máy khác) là đơn thật; đơn trình diễn cũ trong trình duyệt vẫn dùng trang cũ.
    const local = store.get().orders.find((o) => o.id === segments[0]);
    if (local ? isLiveOrder(local) : storefront.isLive()) return mountLiveDetail(root, segments[0], query.get('moi') === '1');
    return mountDetail(root, segments[0], query.get('moi') === '1');
  }
  mountList(root);
  return undefined;
}
