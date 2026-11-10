// Bài chọn gu: bốn câu hỏi ngắn, kết quả là ba sản phẩm hợp nhất kèm điểm khớp và lý do.
// Cách chấm điểm nằm ở recommend.js và được giải thích ngay dưới kết quả để khách hiểu vì sao có gợi ý đó.

import { track } from '#shared/commerce/events.js';
import { matchLabel, pairWith, rankByTaste } from '#shared/commerce/recommend.js';
import { axisLabel, BREWS } from '#shared/data/taste.js';

import { fill, h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { api } from '../state/api.js';
import { productById, products } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { productArt, productCard, toast } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { flyToCart } from '../ui/motion.js';

export const title = 'Tìm gu của bạn';

const KIND = [
  { id: 'ca-phe', label: 'Cà phê', note: 'Hạt rang, pha phin hoặc pha phễu', icon: 'bean' },
  { id: 'tra', label: 'Trà', note: 'Lá sao, hãm ấm', icon: 'leaf' },
  { id: 'both', label: 'Cả hai', note: 'Sáng cà phê, tối trà', icon: 'sparkle' },
];

const TASTE = [
  { id: 'dam', label: 'Đậm đà', note: 'Đắng sâu, hậu ngọt, uống tỉnh người', prefs: { body: 5, edge: 1 }, icon: 'flame' },
  { id: 'thanh', label: 'Thanh nhẹ', note: 'Thơm hoa, dịu êm, dễ uống', prefs: { body: 2, aroma: 5 }, icon: 'hoa' },
  { id: 'ngot', label: 'Ngọt hậu', note: 'Mật ong, caramel, êm cổ', prefs: { sweet: 5, body: 3 }, icon: 'mat' },
  { id: 'cb', label: 'Cân bằng', note: 'Không quá gắt, không quá nhạt', prefs: { body: 3, edge: 3, sweet: 3, aroma: 3 }, icon: 'scale' },
];

const BUDGET = [
  { id: 'rẻ', label: 'Dưới 150.000 ₫', note: 'Một món dùng hằng ngày', max: 150_000, icon: 'tag' },
  { id: 'vừa', label: 'Dưới 400.000 ₫', note: 'Tầm trung, chọn kỹ hơn', max: 400_000, icon: 'tag' },
  { id: 'mọi', label: 'Không giới hạn', note: 'Cho cả món cao cấp', max: 0, icon: 'gift' },
];

const brewOptions = (kind) => {
  const keys = kind === 'tra' ? ['am'] : kind === 'ca-phe' ? ['phin', 'pour', 'lanh', 'loc'] : ['phin', 'pour', 'lanh', 'loc', 'am'];
  const iconOf = { phin: 'phin', pour: 'pour', lanh: 'ice', loc: 'dripbag', am: 'teapot' };
  return [
    ...keys.map((k) => ({ id: k, label: BREWS[k].label, note: BREWS[k].time, icon: iconOf[k] })),
    { id: '', label: 'Chưa chọn', note: 'Chưa có dụng cụ cũng được', icon: 'cup' },
  ];
};

export function mount(root) {
  const answers = { kind: null, taste: null, brew: null, budget: null };
  let step = 0;
  const host = h('div', { class: 'quiz' });
  root.append(h('section', { class: 'wrap quiz-page' }, h('header', { class: 'quiz-head' }, h('h1', null, 'Tìm gu của bạn')), host));

  const questions = () => [
    { key: 'kind', title: 'Bạn muốn tìm gì?', options: KIND },
    { key: 'taste', title: 'Bạn thích vị thế nào?', options: TASTE },
    { key: 'brew', title: 'Bạn pha bằng gì?', options: brewOptions(answers.kind) },
    { key: 'budget', title: 'Ngân sách cho mỗi món?', options: BUDGET },
  ];

  function paint() {
    const qs = questions();
    if (step >= qs.length) return paintResult();
    const q = qs[step];
    fill(
      host,
      h(
        'div',
        {
          class: 'quiz-progress',
          role: 'progressbar',
          'aria-valuemin': 1,
          'aria-valuemax': qs.length,
          'aria-valuenow': step + 1,
          'aria-label': `Câu ${step + 1} trên ${qs.length}`,
        },
        qs.map((_, i) => h('span', { class: i <= step ? 'is-on' : '' })),
      ),
      h('h2', { class: 'quiz-q' }, q.title),
      h(
        'div',
        { class: 'quiz-options', role: 'group', 'aria-label': q.title },
        q.options.map((o) =>
          h(
            'button',
            {
              type: 'button',
              class: 'quiz-option ic-host',
              onClick: () => {
                answers[q.key] = o.id;
                step += 1;
                paint();
              },
            },
            icon(o.icon, { size: 34, stroke: 1.5 }),
            h('strong', null, o.label),
            h('small', null, o.note),
          ),
        ),
      ),
      step > 0 &&
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-quiet btn-small quiz-back',
            onClick: () => {
              step -= 1;
              paint();
            },
          },
          'Quay lại',
        ),
      step === 0 && freeText(),
    );
  }

  // ── Kể bằng lời (cần máy chủ) ────────────────────────────────
  let freeError = '';
  let freeBusy = false;
  function freeText() {
    if (document.documentElement.dataset.server !== 'on') return null;
    const input = h('input', {
      id: 'free-text',
      name: 'free-text',
      type: 'text',
      maxLength: 300,
      placeholder: 'Ví dụ: cà phê đậm, ít chua, dưới 200 nghìn, pha phin',
      autocomplete: 'off',
    });
    return h(
      'form',
      {
        class: 'quiz-free',
        onSubmit: async (e) => {
          e.preventDefault();
          const text = input.value.trim();
          if (!text || freeBusy) return;
          freeBusy = true;
          freeError = '';
          paint();
          try {
            paintTextResult(text, await api.recommendText(text));
          } catch (error) {
            freeError =
              error.status === 429 ? 'Bạn hỏi nhanh quá, đợi vài giây nhé.' : 'Chưa gợi ý được lúc này, bạn thử lại hoặc trả lời bốn câu hỏi bên trên nhé.';
            paint();
          } finally {
            freeBusy = false;
          }
        },
      },
      h('label', { htmlFor: 'free-text' }, 'Hoặc kể bằng lời'),
      h(
        'div',
        { class: 'promo-row' },
        input,
        h('button', { class: 'btn btn-primary', type: 'submit', disabled: freeBusy }, freeBusy ? 'Đang nghĩ...' : 'Gợi ý cho tôi'),
      ),
      freeError && h('p', { class: 'field-error', role: 'alert' }, freeError),
      api.ai() && h('p', { class: 'small muted' }, 'Không nhập thông tin cá nhân.'),
    );
  }

  function paintTextResult(text, res) {
    const items = res.items.map((i) => ({ product: productById(i.id), score: i.score, reasons: i.reasons })).filter((r) => r.product);
    const country = store.get().country;
    const heard = Object.keys(res.interpreted?.prefs ?? {}).length > 0;
    fill(
      host,
      h('h2', { class: 'quiz-q' }, items.length ? 'Gợi ý theo lời bạn kể' : 'Chưa có món khớp'),
      h('p', { class: 'muted' }, `Bạn nói: "${text}"`),
      heard
        ? h('p', { class: 'small' }, res.interpreted.summary || 'Mình đọc được gu của bạn.')
        : h(
            'p',
            { class: 'small muted' },
            'Mình chưa nghe rõ gu cụ thể, nên đưa ra những món được chọn nhiều. Bạn thử nói rõ hơn (đậm hay nhẹ, có chua không, ngân sách) hoặc làm bài bốn câu hỏi.',
          ),
      resultList(items.slice(0, 3), country),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet',
          onClick: () => {
            step = 0;
            paint();
          },
        },
        'Làm lại',
      ),
    );
  }

  /** Có máy chủ thì tính lại có cộng điểm theo hành vi của khách khác (món hay được mua cùng) và thay kết quả nếu khác. */
  async function enhance(prefs) {
    if (!(await api.available())) return;
    try {
      const res = await api.recommendTaste(prefs);
      if (res.items.length && host.querySelector('.quiz-results')) paintResult(res);
    } catch {
      // giữ kết quả tính trong trình duyệt
    }
  }

  /** Danh sách kết quả (dùng cho cả bài trắc nghiệm và ô kể bằng lời). */
  function resultList(top, country) {
    return top.length
      ? h(
          'ol',
          { class: 'quiz-results' },
          top.map(({ product, score, reasons }, i) => {
            const art = productArt(product);
            return h(
              'li',
              { class: 'quiz-result', dataset: { theme: product.id } },
              h('a', { class: 'quiz-art', href: `#/san-pham/${product.id}`, 'aria-label': product.name }, art),
              h(
                'div',
                { class: 'quiz-info' },
                h(
                  'p',
                  { class: 'match' },
                  h('strong', { class: 'num' }, `${score}%`),
                  ` ${matchLabel(score)}`,
                  i === 0 && h('span', { class: 'badge-best' }, 'Hợp nhất'),
                ),
                h('div', { class: 'match-bar', role: 'img', 'aria-label': `Điểm khớp ${score} trên 100` }, h('span', { style: { width: `${score}%` } })),
                h('h3', null, h('a', { href: `#/san-pham/${product.id}` }, product.short)),
                h(
                  'ul',
                  { class: 'reasons' },
                  reasons.length ? reasons.map((r) => h('li', null, icon('check', { size: 16, stroke: 2.2 }), r)) : h('li', null, 'Gần với gu bạn chọn'),
                ),
                h(
                  'div',
                  { class: 'quiz-foot' },
                  h('span', { class: 'price num' }, price(product.priceVnd, country)),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'btn btn-small btn-add',
                      onClick: async () => {
                        await flyToCart(art);
                        store.actions.addToCart(product.id, product.variant?.options[0] ?? '', 1);
                        toast(`Đã thêm ${product.short} vào giỏ`, { action: { label: 'Xem giỏ', href: '#/gio-hang' } });
                      },
                    },
                    icon('plus', { size: 16, stroke: 2.4 }),
                    'Thêm',
                  ),
                ),
              ),
            );
          }),
        )
      : h('div', { class: 'empty-state' }, h('p', null, 'Thử nới ngân sách hoặc chọn "Cả hai" để có thêm lựa chọn.'));
  }

  function paintResult(remote = null) {
    const taste = TASTE.find((t) => t.id === answers.taste);
    const budget = BUDGET.find((b) => b.id === answers.budget);
    const prefs = {
      ...taste.prefs,
      kind: answers.kind === 'both' ? undefined : answers.kind,
      brew: answers.brew || undefined,
      maxPriceVnd: budget.max || undefined,
    };
    const ranked = remote
      ? remote.items.map((i) => ({ product: productById(i.id), score: i.score, reasons: i.reasons })).filter((r) => r.product)
      : rankByTaste(products(), prefs);
    const top = ranked.slice(0, 3);
    if (!remote) {
      track('quiz');
      enhance(prefs);
    }
    const country = store.get().country;

    fill(
      host,
      h('h2', { class: 'quiz-q' }, top.length ? 'Ba món hợp gu bạn nhất' : 'Chưa có món khớp'),
      remote &&
        h(
          'p',
          { class: 'small muted' },
          remote.personalized
            ? 'Đã cộng điểm theo những món bạn từng mua và thói quen của khách khác.'
            : 'Đã cộng điểm theo những món được nhiều khách mua cùng nhau.',
        ),
      h(
        'p',
        { class: 'muted' },
        `Bạn chọn: ${answers.kind === 'both' ? 'cà phê và trà' : answers.kind === 'tra' ? 'trà' : 'cà phê'}, vị ${taste.label.toLowerCase()}${answers.brew ? `, pha ${BREWS[answers.brew].label.toLowerCase()}` : ''}, ${budget.label.toLowerCase()}.`,
      ),
      resultList(top, country),
      top[0] &&
        pairWith(top[0].product, products()).length > 0 &&
        h(
          'section',
          { class: 'quiz-pair' },
          h('h3', null, 'Có thể bạn cần thêm'),
          h(
            'div',
            { class: 'grid' },
            pairWith(top[0].product, products()).map((p) => productCard(p)),
          ),
        ),
      h(
        'details',
        { class: 'quiz-how' },
        h('summary', null, 'Chúng tôi chọn như thế nào?'),
        h(
          'p',
          null,
          `Mỗi sản phẩm được chấm bốn điểm từ 1 đến 5: ${['body', 'edge', 'sweet', 'aroma'].map((a) => axisLabel(a, 'ca-phe').toLowerCase()).join(', ')}. Gu bạn chọn là điểm mong muốn trên các trục đó. Càng gần nhau thì điểm khớp càng cao; pha đúng cách bạn dùng được cộng thêm. Đây là cách tính đơn giản, không theo dõi bạn và không dùng dữ liệu cá nhân.`,
        ),
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn-quiet',
          onClick: () => {
            step = 0;
            Object.assign(answers, { kind: null, taste: null, brew: null, budget: null });
            paint();
          },
        },
        'Làm lại',
      ),
    );
  }

  paint();
}
