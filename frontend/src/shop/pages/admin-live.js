// Phần quản trị cho cửa hàng bán thật: cài đặt cửa hàng (pháp lý, ngân hàng nhận tiền, phí COD), xử lý đơn thật (xác nhận tiền, giao vận,
// hủy, ghi chú, in phiếu), tin nhắn liên hệ, kiểm duyệt đánh giá, nhật ký thao tác, sao lưu và tải ảnh sản phẩm.
// Chỉ dùng được khi đã đăng nhập quản trị (mọi lời gọi đi qua api.admin).

import { fill, h } from '../../common/dom.js';
import { dateText, vndText } from '../logic/format.js';
import { awaitingTransfer, liveStatus } from '../logic/live-status.js';
import { api } from '../state/api.js';
import { storefront } from '../state/storefront.js';
import { toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { photoUrl, stars } from '../ui/product-media.js';

const CARRIERS = ['Giao Hàng Nhanh', 'Giao Hàng Tiết Kiệm', 'Viettel Post', 'J&T Express', 'Ahamove', 'Bưu điện Việt Nam'];

// ── Hộp thoại nhập liệu nhỏ ───────────────────────────────────────
/** Hỏi vài ô nhập trong một hộp thoại. Trả về giá trị đã nhập, hoặc null nếu người dùng bỏ qua. */
function ask({ title, note, fields, confirm = 'Xác nhận' }) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: 'admin-dialog', 'aria-label': title });
    const inputs = fields.map((f) => {
      const control = f.area
        ? h('textarea', { id: `ask-${f.name}`, name: f.name, rows: 3, maxLength: f.max ?? 500, required: f.required })
        : h('input', {
            id: `ask-${f.name}`,
            name: f.name,
            maxLength: f.max ?? 120,
            required: f.required,
            list: f.list ? `ask-list-${f.name}` : null,
            autocomplete: 'off',
          });
      return {
        f,
        control,
        row: h(
          'div',
          { class: 'field' },
          h('label', { htmlFor: `ask-${f.name}` }, f.label),
          control,
          f.list &&
            h(
              'datalist',
              { id: `ask-list-${f.name}` },
              f.list.map((v) => h('option', { value: v })),
            ),
        ),
      };
    });
    const done = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      done(null);
    });
    dialog.append(
      h(
        'form',
        {
          class: 'admin-form',
          onSubmit: (e) => {
            e.preventDefault();
            done(Object.fromEntries(inputs.map(({ f, control }) => [f.name, control.value.trim()])));
          },
        },
        h('h2', null, title),
        note && h('p', { class: 'muted' }, note),
        inputs.map((i) => i.row),
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => done(null) }, 'Bỏ qua'),
          h('button', { type: 'submit', class: 'btn btn-primary' }, confirm),
        ),
      ),
    );
    document.body.append(dialog);
    dialog.showModal();
    inputs[0]?.control.focus();
  });
}

// ── Phiếu đóng gói ────────────────────────────────────────────────
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Mở cửa sổ in phiếu đóng gói: người nhận, hàng cần lấy, và số tiền phải thu hộ với đơn COD. */
export function printSlip(order) {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) return toast('Trình duyệt chặn cửa sổ in, hãy cho phép cửa sổ bật lên');
  const cod = order.payment.method === 'cod' && order.payment.state !== 'SETTLED';
  const profile = storefront.get().profile ?? {};
  w.document
    .write(`<!doctype html><html lang="vi"><meta charset="utf-8"><title>Phiếu ${esc(order.id)}</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#111}h1{font-size:20px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border:1px solid #888;padding:6px 8px;text-align:left}.cod{border:3px solid #000;padding:10px;font-size:18px;font-weight:700;margin:12px 0}small{color:#444}</style>
<h1>${esc(profile.legalName || 'Lách Tách')}</h1><small>${esc(profile.address)} ${esc(profile.phone)}</small>
<h2>Đơn ${esc(order.id)}</h2><small>${esc(dateText(order.createdAt))}</small>
<p><strong>Người nhận:</strong> ${esc(order.customer.fullName)}<br><strong>Điện thoại:</strong> ${esc(order.customer.phone)}<br><strong>Địa chỉ:</strong> ${esc(order.customer.address)}, ${esc(order.customer.city)}</p>
<table><tr><th>Sản phẩm</th><th>Loại</th><th>SL</th></tr>${order.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${esc(i.variant)}</td><td>${esc(i.qty)}</td></tr>`).join('')}</table>
${cod ? `<div class="cod">THU HỘ (COD): ${esc(vndText(order.pricing.totalVnd))}</div>` : `<p><strong>Đã thanh toán.</strong> Không thu tiền khi giao.</p>`}
${order.shipment?.tracking ? `<p>Vận đơn: ${esc(order.shipment.carrier)} ${esc(order.shipment.tracking)}</p>` : ''}
${(order.notes ?? []).length ? `<p><strong>Ghi chú:</strong> ${order.notes.map((n) => esc(n.text)).join('; ')}</p>` : ''}</html>`);
  w.document.close();
  w.focus();
  w.print();
}

// ── Thao tác trên một đơn thật ────────────────────────────────────
const actionButton = (label, onClick, primary = false) =>
  h('button', { type: 'button', class: `btn btn-small ${primary ? 'btn-primary' : 'btn-quiet'}`, onClick }, label);

/** Các nút xử lý của một đơn thật, theo đúng trạng thái hiện tại. `reload` tải lại dữ liệu sau khi đổi. */
export function liveOrderActions(order, reload) {
  const { fulfillment, payment } = order;
  const run = async (action, extra, done) => {
    try {
      await api.admin.orderAction(order.id, action, extra);
      await reload();
      toast(done);
    } catch (error) {
      toast(error.message);
    }
  };
  const buttons = [];
  if (fulfillment === 'packing' && payment.method === 'bank' && payment.state === 'REQUIRES_ACTION')
    buttons.push(actionButton('Đã nhận tiền', () => run('capture', {}, 'Đã ghi nhận tiền chuyển khoản'), true));
  if (fulfillment === 'packing' && (payment.method === 'cod' || payment.state === 'CAPTURED')) {
    buttons.push(
      actionButton(
        'Giao cho vận chuyển',
        async () => {
          const v = await ask({
            title: `Giao đơn ${order.id}`,
            note: 'Nhập đơn vị vận chuyển và mã vận đơn để khách theo dõi.',
            fields: [
              { name: 'carrier', label: 'Đơn vị vận chuyển', list: CARRIERS, required: true },
              { name: 'tracking', label: 'Mã vận đơn', max: 60 },
            ],
            confirm: 'Đã giao cho vận chuyển',
          });
          if (v) run('ship', v, 'Đã chuyển đơn sang đang giao');
        },
        true,
      ),
    );
  }
  if (fulfillment === 'shipped')
    buttons.push(actionButton(payment.method === 'cod' ? 'Đã giao, đã thu tiền' : 'Đã giao', () => run('deliver', {}, 'Đơn đã giao'), true));
  if (fulfillment === 'packing') {
    buttons.push(
      actionButton('Hủy đơn', async () => {
        const v = await ask({
          title: `Hủy đơn ${order.id}`,
          note: 'Hàng được trả lại kho. Nếu khách đã chuyển khoản, bạn cần hoàn tiền thủ công.',
          fields: [{ name: 'reason', label: 'Lý do hủy', max: 200 }],
          confirm: 'Hủy đơn',
        });
        if (v) run('cancel', v, 'Đã hủy đơn');
      }),
    );
  }
  buttons.push(
    actionButton('Ghi chú', async () => {
      const v = await ask({
        title: `Ghi chú cho đơn ${order.id}`,
        note: 'Chỉ cửa hàng thấy, khách không thấy.',
        fields: [{ name: 'note', label: 'Nội dung', area: true, required: true }],
        confirm: 'Lưu ghi chú',
      });
      if (v) run('note', v, 'Đã lưu ghi chú');
    }),
    actionButton('In phiếu', () => printSlip(order)),
  );
  return h('div', { class: 'ad-actions-col' }, buttons);
}

/** Bảng đơn thật: bộ lọc theo việc cần làm, trạng thái một câu, ghi chú và vận đơn. */
export function liveOrdersTable(orders, reload) {
  const FILTERS = [
    ['open', 'Đang xử lý', (o) => ['packing', 'shipped'].includes(o.fulfillment)],
    ['transfer', 'Chờ chuyển khoản', awaitingTransfer],
    ['done', 'Đã giao', (o) => o.fulfillment === 'delivered'],
    ['cancelled', 'Đã hủy', (o) => o.fulfillment === 'cancelled'],
    ['all', 'Tất cả', () => true],
  ];
  let filter = 'open';
  const holder = h('div');
  const paint = () => {
    const pick = FILTERS.find(([id]) => id === filter)[2];
    const rows = orders.filter(pick);
    fill(
      holder,
      h(
        'div',
        { class: 'admin-controls' },
        h(
          'label',
          { class: 'sort' },
          h('span', null, 'Hiện'),
          h(
            'select',
            {
              onChange: (e) => {
                filter = e.target.value;
                paint();
              },
            },
            FILTERS.map(([id, label, fn]) => h('option', { value: id, selected: id === filter }, `${label} (${orders.filter(fn).length})`)),
          ),
        ),
      ),
      rows.length
        ? h(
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
                  ['Mã đơn', 'Khách', 'Hàng', 'Tổng', 'Trạng thái', 'Thao tác'].map((t) => h('th', { scope: 'col' }, t)),
                ),
              ),
              h(
                'tbody',
                null,
                rows.map((o) => {
                  const status = liveStatus(o);
                  return h(
                    'tr',
                    null,
                    h(
                      'th',
                      { scope: 'row' },
                      h('a', { href: `#/don-hang/${o.id}`, class: 'num' }, o.id),
                      h('p', { class: 'muted small' }, dateText(o.createdAt)),
                    ),
                    h(
                      'td',
                      null,
                      o.customer?.fullName || '–',
                      h('p', { class: 'muted small' }, [o.customer?.phone, o.customer?.city].filter(Boolean).join(' · ')),
                      h('p', { class: 'muted small' }, o.customer?.address),
                    ),
                    h('td', null, o.items.map((i) => `${i.qty} x ${i.name}${i.variant ? ` (${i.variant})` : ''}`).join(', ')),
                    h(
                      'td',
                      { class: 'num' },
                      vndText(o.pricing.totalVnd),
                      h('p', { class: 'muted small' }, o.payment.method === 'cod' ? 'COD' : 'Chuyển khoản'),
                    ),
                    h(
                      'td',
                      null,
                      h('span', { class: `chip-state is-${status.tone}` }, status.label),
                      o.cancel?.refundDue && h('p', { class: 'small is-bad-text' }, 'Cần hoàn tiền cho khách'),
                      o.shipment?.tracking && h('p', { class: 'muted small' }, `${o.shipment.carrier} ${o.shipment.tracking}`),
                      (o.notes ?? []).map((n) => h('p', { class: 'muted small' }, `Ghi chú: ${n.text}`)),
                    ),
                    h('td', null, liveOrderActions(o, reload)),
                  );
                }),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Không có đơn nào trong mục này.'),
    );
  };
  paint();
  return holder;
}

// ── Cài đặt cửa hàng ──────────────────────────────────────────────
function field(name, label, value, props = {}) {
  return h(
    'div',
    { class: 'field' },
    h('label', { htmlFor: `st-${name}` }, label),
    h('input', { id: `st-${name}`, name, value: value ?? '', ...props }),
    props.hint && h('p', { class: 'small muted' }, props.hint),
  );
}

export function settingsTab(body) {
  const issuesBox = h('div');
  const holder = h('div');
  fill(body, issuesBox, holder);

  async function load() {
    let data;
    try {
      data = await api.admin.settings();
    } catch (error) {
      fill(holder, h('p', { class: 'field-error' }, error.message));
      return;
    }
    paint(data);
  }

  function paint({ settings: s, banks, issues }) {
    fill(
      issuesBox,
      issues.length
        ? h(
            'div',
            { class: 'banner is-bad', role: 'status' },
            icon('info', { size: 20 }),
            h(
              'div',
              null,
              h('p', null, h('strong', null, 'Còn việc cần làm trước khi mở bán:')),
              h(
                'ul',
                null,
                issues.map((i) => h('li', null, i)),
              ),
            ),
          )
        : h('div', { class: 'banner' }, icon('check-circle', { size: 20 }), h('p', null, 'Thông tin cửa hàng đã đủ để nhận đơn.')),
    );
    const bank = h(
      'select',
      { id: 'st-bankBin', name: 'bankBin' },
      h('option', { value: '' }, 'Chọn ngân hàng'),
      banks.map((b) => h('option', { value: b.bin, selected: b.bin === s.bankBin }, b.name)),
    );
    const flag = (name, label, on) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', name, checked: on }), h('span', null, label));
    const form = h(
      'form',
      {
        class: 'admin-form',
        onSubmit: async (e) => {
          e.preventDefault();
          const f = new FormData(form);
          const patch = Object.fromEntries([...f.entries()].filter(([k]) => !['notifiedMoit', 'codEnabled', 'bankEnabled'].includes(k)));
          patch.notifiedMoit = f.get('notifiedMoit') === 'on';
          patch.codEnabled = f.get('codEnabled') === 'on';
          patch.bankEnabled = f.get('bankEnabled') === 'on';
          patch.codFeeVnd = Number(f.get('codFeeVnd')) || 0;
          try {
            const saved = await api.admin.saveSettings(patch);
            await storefront.load();
            paint(saved);
            toast('Đã lưu cài đặt');
          } catch (error) {
            toast(error.message);
          }
        },
      },
      h('h2', null, 'Thông tin cửa hàng'),
      h('p', { class: 'muted' }, 'Hiện ở chân trang và các trang chính sách. Quy định thương mại điện tử yêu cầu công bố rõ chủ thể kinh doanh.'),
      h(
        'div',
        { class: 'admin-form-grid' },
        field('legalName', 'Tên pháp lý (cửa hàng hoặc chủ kinh doanh)', s.legalName, { maxLength: 120 }),
        field('taxId', 'Mã số thuế (10 đến 14 chữ số)', s.taxId, { inputMode: 'numeric' }),
        field('businessLicense', 'Số giấy đăng ký kinh doanh', s.businessLicense, { maxLength: 160 }),
        field('address', 'Địa chỉ kinh doanh', s.address, { maxLength: 240 }),
        field('phone', 'Điện thoại', s.phone, { type: 'tel' }),
        field('email', 'Email liên hệ', s.email, { type: 'email' }),
        field('hours', 'Giờ làm việc', s.hours, { maxLength: 80 }),
      ),
      flag('notifiedMoit', 'Đã thông báo website với Bộ Công Thương (hiện huy hiệu ở chân trang)', s.notifiedMoit),
      h('h2', null, 'Mạng xã hội'),
      h(
        'div',
        { class: 'admin-form-grid' },
        field('zalo', 'Zalo (liên kết https)', s.zalo, { type: 'url' }),
        field('facebook', 'Facebook', s.facebook, { type: 'url' }),
        field('instagram', 'Instagram', s.instagram, { type: 'url' }),
        field('tiktok', 'TikTok', s.tiktok, { type: 'url' }),
      ),
      h('h2', null, 'Chuyển khoản ngân hàng'),
      h('p', { class: 'muted' }, 'Tài khoản nhận tiền hiện cho khách cùng mã VietQR. Hãy dùng tài khoản đứng tên chủ cửa hàng.'),
      flag('bankEnabled', 'Nhận chuyển khoản', s.bankEnabled),
      h(
        'div',
        { class: 'admin-form-grid' },
        h('div', { class: 'field' }, h('label', { htmlFor: 'st-bankBin' }, 'Ngân hàng'), bank),
        field('accountNumber', 'Số tài khoản', s.accountNumber, { inputMode: 'numeric' }),
        field('accountName', 'Tên chủ tài khoản (không dấu, in hoa)', s.accountName, { maxLength: 60 }),
      ),
      h('h2', null, 'Thanh toán khi nhận hàng (COD)'),
      flag('codEnabled', 'Nhận thanh toán khi nhận hàng', s.codEnabled),
      h(
        'div',
        { class: 'admin-form-grid' },
        field('codFeeVnd', 'Phí thu hộ cộng vào đơn (₫, 0 đến 100.000)', s.codFeeVnd, { type: 'number', min: 0, max: 100000, step: 1000 }),
      ),
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-primary' }, 'Lưu cài đặt')),
    );
    const backup = h(
      'section',
      { class: 'panel admin-panel' },
      h('h2', null, 'Sao lưu dữ liệu'),
      h(
        'p',
        { class: 'muted' },
        'Máy chủ tự sao lưu mỗi ngày vào thư mục database/data/sao-luu. Hãy tải một bản về máy định kỳ: bản sao cùng ổ đĩa với máy chủ sẽ mất nếu ổ đĩa hỏng.',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet',
          onClick: async () => {
            try {
              await downloadBackup();
            } catch (error) {
              toast(error.message);
            }
          },
        },
        'Tải bản sao lưu cơ sở dữ liệu',
      ),
    );
    fill(holder, form, backup);
  }

  load();
  return () => {};
}

async function downloadBackup() {
  const blob = await api.admin.backup();
  const link = h('a', { href: URL.createObjectURL(blob), download: `lachtach-${new Date().toISOString().slice(0, 10)}.db` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// ── Tin nhắn liên hệ ──────────────────────────────────────────────
export function messagesTab(body) {
  const paint = async () => {
    try {
      const { messages } = await api.admin.messages();
      fill(
        body,
        messages.length
          ? h(
              'ul',
              { class: 'admin-list' },
              messages.map((m) =>
                h(
                  'li',
                  { class: `panel${m.handled ? ' is-off' : ''}` },
                  h(
                    'div',
                    { class: 'panel-head' },
                    h('h3', null, m.name),
                    h('span', { class: `chip-state ${m.handled ? 'is-ok' : 'is-warn'}` }, m.handled ? 'Đã xử lý' : 'Chưa xử lý'),
                  ),
                  h('p', { class: 'muted small' }, `${dateText(m.createdAt)} · `, h('a', { href: `mailto:${m.email}` }, m.email), m.phone && ` · ${m.phone}`),
                  h('p', null, m.message),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'btn btn-quiet btn-small',
                      onClick: async () => {
                        await api.admin.handleMessage(m.id, !m.handled).catch((e) => toast(e.message));
                        paint();
                      },
                    },
                    m.handled ? 'Đánh dấu chưa xử lý' : 'Đánh dấu đã xử lý',
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Chưa có tin nhắn nào từ trang Liên hệ.'),
      );
    } catch (error) {
      fill(body, h('p', { class: 'field-error' }, error.message));
    }
  };
  paint();
  return () => {};
}

// ── Đánh giá ──────────────────────────────────────────────────────
export function reviewsTab(body) {
  const paint = async () => {
    try {
      const { reviews } = await api.admin.reviews();
      fill(
        body,
        reviews.length
          ? h(
              'ul',
              { class: 'admin-list' },
              reviews.map((r) =>
                h(
                  'li',
                  { class: 'panel' },
                  h(
                    'div',
                    { class: 'panel-head' },
                    h('div', null, stars(r.rating, { size: 15 }), ' ', h('strong', null, r.title || r.productId)),
                    r.sample && h('span', { class: 'tag-sample' }, 'Dữ liệu mẫu'),
                  ),
                  h('p', { class: 'muted small' }, `${r.productId} · ${r.fullName || r.email} · ${dateText(r.createdAt)}`),
                  h('p', null, r.body),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'btn btn-quiet btn-small',
                      onClick: async () => {
                        if (!confirm('Xóa đánh giá này?')) return;
                        await api.admin.removeReview(r.id).catch((e) => toast(e.message));
                        paint();
                      },
                    },
                    'Xóa đánh giá',
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Chưa có đánh giá nào. Chỉ khách đã mua và nhận hàng mới viết được đánh giá.'),
      );
    } catch (error) {
      fill(body, h('p', { class: 'field-error' }, error.message));
    }
  };
  paint();
  return () => {};
}

// ── Nhật ký thao tác ──────────────────────────────────────────────
export function auditTab(body) {
  (async () => {
    try {
      const { log } = await api.admin.audit();
      fill(
        body,
        log.length
          ? h(
              'div',
              { class: 'table-wrap admin-table', tabIndex: 0 },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    ['Lúc', 'Thao tác', 'Đối tượng', 'Chi tiết'].map((t) => h('th', { scope: 'col' }, t)),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  log.map((l) =>
                    h('tr', null, h('td', null, dateText(l.at)), h('td', null, l.action), h('td', { class: 'num' }, l.target), h('td', null, l.detail)),
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'Chưa có thao tác nào được ghi lại.'),
      );
    } catch (error) {
      fill(body, h('p', { class: 'field-error' }, error.message));
    }
  })();
  return () => {};
}

// ── Ảnh sản phẩm trong biểu mẫu ───────────────────────────────────
async function downscale(file, max = 1400) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.85);
}

/** Danh sách ảnh của sản phẩm trong biểu mẫu: thêm ảnh (thu nhỏ trong trình duyệt rồi tải lên), bỏ ảnh, đặt ảnh đầu. Trả về { el, value() }. */
export function photosEditor(initial, productName) {
  let photos = (initial ?? []).map((p) => ({ ...p }));
  const list = h('ul', { class: 'photo-edit' });
  const status = h('p', { class: 'small muted', role: 'status' });
  const paint = () =>
    fill(
      list,
      photos.map((p, i) =>
        h(
          'li',
          null,
          h('img', { src: photoUrl(p.src), alt: p.alt || productName || '', width: 72, height: 72 }),
          h(
            'div',
            null,
            i === 0
              ? h('strong', { class: 'small' }, 'Ảnh đầu')
              : h(
                  'button',
                  {
                    type: 'button',
                    class: 'link-btn small',
                    onClick: () => {
                      photos = [p, ...photos.filter((x) => x !== p)];
                      paint();
                    },
                  },
                  'Đặt làm ảnh đầu',
                ),
            h(
              'button',
              {
                type: 'button',
                class: 'link-btn small',
                onClick: () => {
                  photos = photos.filter((x) => x !== p);
                  paint();
                },
              },
              'Bỏ ảnh',
            ),
          ),
        ),
      ),
    );
  const input = h('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp',
    multiple: true,
    id: 'f-photos',
    onChange: async () => {
      for (const file of [...input.files]) {
        if (photos.length >= 8) break;
        status.textContent = `Đang tải ${file.name}…`;
        try {
          const { url } = await api.admin.upload(await downscale(file));
          photos.push({ src: url, alt: productName || '' });
          paint();
        } catch (error) {
          status.textContent = error.message;
          return;
        }
      }
      input.value = '';
      status.textContent = '';
    },
  });
  paint();
  return {
    el: h(
      'div',
      { class: 'field' },
      h('label', { htmlFor: 'f-photos' }, 'Ảnh sản phẩm (tối đa 8, tự thu nhỏ trước khi tải lên)'),
      list,
      input,
      status,
      h('p', { class: 'small muted' }, 'Dùng ảnh do chính bạn chụp. Ảnh minh họa lấy từ nguồn mở nên thay bằng ảnh thật của sản phẩm trước khi bán.'),
    ),
    value: () => photos,
  };
}
