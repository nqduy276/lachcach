// Đơn hàng khi cửa hàng bán thật. Trạng thái do chủ cửa hàng cập nhật (xác nhận đã nhận tiền, giao cho vận chuyển, hủy), nên trang này
// hỏi máy chủ khi mở và mỗi 30 giây. Khách chuyển khoản thấy ngay thông tin tài khoản và mã VietQR; khách COD thấy số tiền cần chuẩn bị.

import { markSvg } from '../../common/brand.js';
import { fill, h } from '../../common/dom.js';
import { dateText, price } from '../logic/format.js';
import { awaitingTransfer, liveStatus } from '../logic/live-status.js';
import { accountStore } from '../state/account.js';
import { api } from '../state/api.js';
import { productById } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { storefront } from '../state/storefront.js';
import { toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { miniArt } from '../ui/layout.js';

export { isLiveOrder } from '../logic/live-status.js';

export const liveChip = (order) => {
  const { label, tone } = liveStatus(order);
  return h('span', { class: `chip-state is-${tone}` }, label);
};

const methodName = (method) => (method === 'bank' ? 'Chuyển khoản ngân hàng' : 'Thanh toán khi nhận hàng (COD)');

async function copy(text, message) {
  try {
    await navigator.clipboard.writeText(String(text));
    toast(message);
  } catch {
    toast(String(text));
  }
}

function copyButton(text, label) {
  return h(
    'button',
    { type: 'button', class: 'btn btn-quiet btn-small', 'aria-label': `Sao chép ${label}`, onClick: () => copy(text, `Đã sao chép ${label}`) },
    'Sao chép',
  );
}

/** Đồng hồ hạn giữ đơn: chuyển khoản phải về trước mốc này, nếu không đơn tự hủy. */
const deadline = (order) => new Date(new Date(order.createdAt).getTime() + storefront.get().orderExpireHours * 3_600_000);

function bankPanel(order) {
  const bank = storefront.get().bank;
  if (!bank) return null;
  const amount = order.pricing.totalVnd;
  const qr = `https://img.vietqr.io/image/${encodeURIComponent(bank.bin)}-${encodeURIComponent(bank.accountNumber)}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(order.id)}&accountName=${encodeURIComponent(bank.accountName)}`;
  const rows = [
    ['Ngân hàng', bank.bankName],
    ['Số tài khoản', bank.accountNumber, bank.accountNumber, 'số tài khoản'],
    ['Chủ tài khoản', bank.accountName],
    ['Số tiền', price(amount, 'VN'), amount, 'số tiền'],
    ['Nội dung chuyển khoản', order.id, order.id, 'nội dung chuyển khoản'],
  ];
  return h(
    'section',
    { class: 'panel bank-panel' },
    h('h2', null, 'Chuyển khoản để hoàn tất đơn'),
    h(
      'p',
      { class: 'muted' },
      `Chuyển đúng số tiền và ghi đúng nội dung để cửa hàng nhận ra đơn. Đơn được giữ đến ${dateText(deadline(order).toISOString())}, quá hạn mà chưa thấy tiền thì đơn tự hủy.`,
    ),
    h(
      'div',
      { class: 'bank-grid' },
      h('img', {
        class: 'bank-qr',
        src: qr,
        alt: `Mã VietQR chuyển ${price(amount, 'VN')} cho đơn ${order.id}`,
        width: 220,
        height: 220,
        loading: 'eager',
        referrerPolicy: 'no-referrer',
      }),
      h(
        'dl',
        { class: 'facts bank-facts' },
        rows.map(([label, value, raw, what]) =>
          h('div', null, h('dt', null, label), h('dd', null, h('span', { class: 'num' }, value), raw !== undefined && copyButton(raw, what))),
        ),
      ),
    ),
    h(
      'p',
      { class: 'small muted' },
      'Quét mã bằng ứng dụng của bất kỳ ngân hàng nào ở Việt Nam, hoặc nhập thông tin bên cạnh. Cửa hàng xác nhận thủ công khi tiền về, thường trong giờ làm việc.',
    ),
  );
}

function timeline(order) {
  if (order.fulfillment === 'cancelled') {
    return h(
      'ol',
      { class: 'timeline' },
      h('li', { class: 'is-done' }, h('span', { class: 'tl-dot', 'aria-hidden': 'true' }, icon('check', { size: 14, stroke: 3 })), 'Đã đặt hàng'),
      h(
        'li',
        { class: 'is-done is-cancelled', 'aria-current': 'step' },
        h('span', { class: 'tl-dot', 'aria-hidden': 'true' }, icon('close', { size: 14, stroke: 3 })),
        'Đã hủy',
      ),
    );
  }
  const rank = { packing: 0, shipped: 1, delivered: 2 }[order.fulfillment] ?? 0;
  const labels = ['Đã đặt hàng', 'Đang chuẩn bị', 'Đang giao hàng', 'Đã giao'];
  const reached = [true, true, rank >= 1, rank >= 2];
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

function shipmentPanel(order) {
  const s = order.shipment;
  if (!s) return null;
  return h(
    'section',
    { class: 'panel' },
    h('h2', null, 'Vận chuyển'),
    h(
      'dl',
      { class: 'facts' },
      s.carrier && h('div', null, h('dt', null, 'Đơn vị vận chuyển'), h('dd', null, s.carrier)),
      s.tracking && h('div', null, h('dt', null, 'Mã vận đơn'), h('dd', null, h('span', { class: 'num' }, s.tracking), copyButton(s.tracking, 'mã vận đơn'))),
      s.shippedAt && h('div', null, h('dt', null, 'Giao cho vận chuyển'), h('dd', null, dateText(s.shippedAt))),
    ),
  );
}

function statusBanner(order) {
  const { payment, fulfillment } = order;
  if (fulfillment === 'cancelled') {
    return h(
      'div',
      { class: 'banner is-bad' },
      icon('info', { size: 20 }),
      h(
        'p',
        null,
        `Đơn đã hủy${order.cancel?.reason ? `: ${order.cancel.reason}` : ''}. `,
        order.cancel?.refundDue ? 'Cửa hàng sẽ hoàn lại tiền bạn đã chuyển trong vòng 7 ngày làm việc.' : 'Hàng đã được trả lại kho.',
      ),
    );
  }
  if (payment.method === 'cod' && fulfillment !== 'delivered')
    return h(
      'div',
      { class: 'banner' },
      icon('info', { size: 20 }),
      h('p', null, `Bạn thanh toán ${price(order.pricing.totalVnd, 'VN')} bằng tiền mặt khi nhận hàng. Hãy kiểm tra hàng trước khi trả tiền.`),
    );
  return null;
}

export function mountLiveDetail(root, id, isNew) {
  const holder = h('section', { class: 'wrap order-page live-order' });
  root.append(holder);
  let order = store.get().orders.find((o) => o.id === id) ?? null;
  let missing = false;
  let busy = false;

  const paint = () => {
    if (!order) {
      fill(
        holder,
        missing
          ? h(
              'div',
              { class: 'empty-state' },
              h('h1', null, 'Không tìm thấy đơn hàng'),
              h('p', null, `Không có đơn ${id} khớp với tài khoản hoặc email của bạn.`),
              h('a', { class: 'btn btn-primary', href: '#/don-hang' }, 'Xem đơn của tôi'),
            )
          : h('p', { class: 'muted' }, 'Đang tải đơn hàng…'),
      );
      return;
    }
    const profile = storefront.get().profile ?? {};
    const status = liveStatus(order);
    const needsPayment = awaitingTransfer(order);
    fill(
      holder,
      isNew
        ? h(
            'header',
            { class: 'order-hero' },
            h('span', { class: 'seal', role: 'img', 'aria-label': 'Đã nhận đơn' }, fromMark()),
            h(
              'div',
              null,
              h('h1', null, 'Đã nhận đơn hàng'),
              h(
                'p',
                null,
                `Cảm ơn ${order.customer.fullName || 'bạn'}. Mã đơn ${order.id}. Chúng tôi sẽ cập nhật trạng thái tại trang này${order.customer.email ? ` và qua email ${order.customer.email}` : ''}.`,
              ),
              h('p', { class: 'muted small' }, `Dự kiến giao ${order.shipping.window ?? order.shipping.days}.`),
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
          statusBanner(order),
          needsPayment && bankPanel(order),
          h(
            'section',
            { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h2', null, 'Trạng thái'), h('span', { class: `chip-state is-${status.tone}` }, status.label)),
            timeline(order),
            order.fulfillment === 'packing' &&
              h('p', { class: 'muted small' }, 'Cửa hàng đang chuẩn bị hàng; có mã vận đơn là hàng đã giao cho đơn vị vận chuyển.'),
          ),
          shipmentPanel(order),
          h(
            'section',
            { class: 'panel' },
            h('div', { class: 'panel-head' }, h('h2', null, 'Thanh toán')),
            h(
              'dl',
              { class: 'facts' },
              h('div', null, h('dt', null, 'Cách thanh toán'), h('dd', null, methodName(order.payment.method))),
              h('div', null, h('dt', null, 'Số tiền'), h('dd', { class: 'num' }, price(order.pricing.totalVnd, 'VN'))),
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
                  h('span', { class: 'thumb', 'aria-hidden': 'true' }, p ? miniArt(p) : null, h('span', { class: 'qty-badge num' }, i.qty)),
                  h('div', null, h('p', { class: 'line-name' }, p?.short ?? i.name), i.variant && h('p', { class: 'muted small' }, i.variant)),
                  h('p', { class: 'num' }, price(i.priceVnd * i.qty, 'VN')),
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
            h('div', null, h('dt', null, 'Tạm tính'), h('dd', { class: 'num' }, price(order.pricing.subtotalVnd, 'VN'))),
            ...(order.pricing.personal ?? []).map((o) =>
              h('div', { class: 'is-discount' }, h('dt', null, o.label), h('dd', { class: 'num' }, `−${price(o.vnd, 'VN')}`)),
            ),
            order.pricing.discountVnd > 0 &&
              h(
                'div',
                { class: 'is-discount' },
                h('dt', null, `Giảm giá${order.pricing.promo ? ` (${order.pricing.promo})` : ''}`),
                h('dd', { class: 'num' }, `−${price(order.pricing.discountVnd, 'VN')}`),
              ),
            h(
              'div',
              null,
              h('dt', null, 'Vận chuyển'),
              h('dd', { class: 'num' }, order.pricing.shippingVnd === 0 ? 'Miễn phí' : price(order.pricing.shippingVnd, 'VN')),
            ),
            order.pricing.paymentFeeVnd > 0 &&
              h('div', null, h('dt', null, 'Phí thu hộ (COD)'), h('dd', { class: 'num' }, price(order.pricing.paymentFeeVnd, 'VN'))),
            h('div', { class: 'is-total' }, h('dt', null, 'Tổng cộng'), h('dd', { class: 'num' }, price(order.pricing.totalVnd, 'VN'))),
          ),
          h('h3', null, 'Giao tới'),
          h(
            'address',
            null,
            h('strong', null, order.customer.fullName),
            h('br'),
            order.customer.address,
            h('br'),
            order.customer.city,
            h('br'),
            order.customer.phone,
          ),
          order.fulfillment === 'packing' && h('button', { type: 'button', class: 'btn btn-quiet btn-block', disabled: busy, onClick: cancel }, 'Hủy đơn'),
          (profile.phone || profile.email) &&
            h(
              'p',
              { class: 'small muted' },
              'Cần hỗ trợ? ',
              profile.phone && h('a', { href: `tel:${profile.phone.replace(/[^\d+]/g, '')}` }, profile.phone),
              profile.phone && profile.email && ' · ',
              profile.email && h('a', { href: `mailto:${profile.email}` }, profile.email),
            ),
          h('a', { class: 'btn btn-primary btn-block', href: '#/cua-hang' }, 'Tiếp tục mua sắm'),
        ),
      ),
    );
  };

  const fromMark = () => {
    const wrap = h('span');
    wrap.innerHTML = markSvg({ size: 64 });
    return wrap.firstElementChild;
  };

  async function cancel() {
    if (!window.confirm('Bạn muốn hủy đơn này? Hàng sẽ được trả lại kho.')) return;
    busy = true;
    paint();
    try {
      const { order: fresh } = await api.cancelOrder(id, order.customer.email || accountStore.get()?.email || '', 'Khách hủy đơn');
      apply(fresh);
      toast('Đã hủy đơn');
    } catch (error) {
      toast(error.message || 'Chưa hủy được đơn');
    } finally {
      busy = false;
      paint();
    }
  }

  function apply(fresh) {
    order = { ...(order ?? {}), ...fresh, country: 'VN', live: true };
    if (store.get().orders.some((o) => o.id === id))
      store.actions.updateOrder(id, {
        fulfillment: fresh.fulfillment,
        payment: fresh.payment,
        shipment: fresh.shipment,
        cancel: fresh.cancel,
        pricing: fresh.pricing,
      });
  }

  async function refresh() {
    const email = order?.customer?.email || accountStore.get()?.email || '';
    try {
      const { order: fresh } = await api.order(id, email);
      apply(fresh);
      missing = false;
    } catch (error) {
      if (error.status === 404 && !order) missing = true;
      // mất mạng thì giữ bản đang có
    }
    paint();
  }

  paint();
  refresh();
  const timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, 30_000);
  return () => clearInterval(timer);
}
