// Đánh giá sản phẩm của khách thật: tóm tắt điểm, danh sách, và biểu mẫu cho người đã mua. Không có máy chủ thì không hiện gì
// (đánh giá cần cơ sở dữ liệu). Chỉ khách đã thanh toán đơn có sản phẩm này mới viết được; máy chủ kiểm tra điều đó.

import { fill, h } from '../../common/dom.js';
import { api } from '../state/api.js';
import { toast } from './components.js';
import { stars } from './product-media.js';

const vnDate = (iso) => new Date(iso).toLocaleDateString('vi-VN');
const vnNumber = (n) => String(n).replace('.', ',');

function summaryBlock({ avg, count, distribution }) {
  return h(
    'div',
    { class: 'reviews-summary' },
    h(
      'div',
      { class: 'reviews-score' },
      h('strong', { class: 'num' }, count ? vnNumber(avg) : '–'),
      stars(avg, { size: 20 }),
      h('span', { class: 'muted' }, count ? `${count} đánh giá` : 'Chưa có đánh giá'),
    ),
    h(
      'ul',
      { class: 'reviews-bars', 'aria-label': 'Phân bố số sao' },
      [5, 4, 3, 2, 1].map((n) =>
        h(
          'li',
          null,
          h('span', { class: 'num' }, `${n} sao`),
          h('span', { class: 'bar' }, h('span', { style: { width: `${count ? Math.round((distribution[n] / count) * 100) : 0}%` } })),
          h('span', { class: 'num muted' }, distribution[n]),
        ),
      ),
    ),
  );
}

function reviewItem(r) {
  return h(
    'li',
    { class: 'review' },
    h(
      'div',
      { class: 'review-head' },
      stars(r.rating, { size: 15 }),
      r.title && h('strong', null, r.title),
      r.sample && h('span', { class: 'tag-sample' }, 'Dữ liệu mẫu'),
    ),
    h('p', null, r.body),
    h('p', { class: 'review-meta muted small' }, `${r.author} · ${vnDate(r.createdAt)}`),
  );
}

function writeForm(product, data, reload) {
  const mine = data.mine;
  let rating = mine?.rating ?? 0;
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const pills = [1, 2, 3, 4, 5].map((n) =>
    h(
      'label',
      { class: 'pill' },
      h('input', { type: 'radio', name: 'rating', value: n, checked: n === rating, onChange: () => (rating = n) }),
      h('span', null, `${n} sao`),
    ),
  );
  const title = h('input', { id: 'rv-title', name: 'title', maxLength: 80, value: mine?.title ?? '', autocomplete: 'off' });
  const body = h('textarea', { id: 'rv-body', name: 'body', rows: 4, maxLength: 1000, required: true, value: mine?.body ?? '' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, mine ? 'Cập nhật đánh giá' : 'Gửi đánh giá');
  return h(
    'form',
    {
      class: 'review-form',
      noValidate: true,
      onSubmit: async (event) => {
        event.preventDefault();
        error.hidden = true;
        if (!rating) return showError('Chọn số sao từ 1 đến 5');
        if (body.value.trim().length < 10) return showError('Hãy viết ít nhất 10 ký tự về sản phẩm');
        submit.disabled = true;
        try {
          await api.writeReview(product.id, { rating, title: title.value, body: body.value });
          toast('Cảm ơn bạn đã đánh giá');
          await reload();
        } catch (e) {
          showError(e.message);
          submit.disabled = false;
        }
      },
    },
    h('h3', null, mine ? 'Đánh giá của bạn' : 'Viết đánh giá'),
    h('fieldset', { class: 'variant' }, h('legend', null, 'Bạn chấm mấy sao?'), h('div', { class: 'pills' }, pills)),
    h('div', { class: 'field' }, h('label', { htmlFor: 'rv-title' }, 'Tiêu đề (không bắt buộc)'), title),
    h('div', { class: 'field' }, h('label', { htmlFor: 'rv-body' }, 'Nhận xét của bạn'), body),
    error,
    submit,
  );
  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }
}

/** Khối đánh giá của một sản phẩm; ẩn cho tới khi tải được dữ liệu từ máy chủ. */
export function reviewsSection(product) {
  const root = h('section', { class: 'reviews', id: 'danh-gia', 'aria-labelledby': 'reviews-title', hidden: true });

  async function load() {
    if (!(await api.available())) return;
    let data;
    try {
      data = await api.reviews(product.id);
    } catch {
      return;
    }
    let gate = null;
    if (data.canReview) gate = writeForm(product, data, load);
    else if (!data.loggedIn)
      gate = h('p', { class: 'review-gate muted' }, h('a', { href: '#/tai-khoan' }, 'Đăng nhập'), ' và mua sản phẩm này để viết đánh giá.');
    else gate = h('p', { class: 'review-gate muted' }, 'Chỉ khách đã mua sản phẩm này mới viết được đánh giá.');
    fill(
      root,
      h('h2', { id: 'reviews-title' }, 'Đánh giá của khách'),
      summaryBlock(data.summary),
      data.reviews.length
        ? h('ul', { class: 'review-list' }, data.reviews.map(reviewItem))
        : h('p', { class: 'muted' }, 'Chưa có đánh giá nào. Hãy là người đầu tiên sau khi nhận hàng.'),
      gate,
    );
    root.hidden = false;
  }
  load();
  return root;
}
