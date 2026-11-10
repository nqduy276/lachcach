// Thành phần hiển thị "gu" của sản phẩm: thang đo bốn trục, mức rang, chip mùi vị và thẻ công thức pha.
// Dữ liệu và từ vựng nằm ở data/taste.js; ở đây chỉ là giao diện.

import { axisLabel, BREWS, FLAVORS, ROASTS, TASTE_AXES } from '#shared/data/taste.js';

import { h } from '../../common/dom.js';
import { icon } from './icons.js';

/** Năm hạt cà phê, `level` hạt đầu được tô đậm. Dùng cho mức rang. */
export function roastBeans(level) {
  return h(
    'span',
    { class: 'roast', role: 'img', 'aria-label': `${ROASTS[level - 1] ?? ''}, mức ${level} trên 5` },
    [1, 2, 3, 4, 5].map((n) =>
      h(
        'span',
        { class: `roast-bean${n <= level ? ' is-on' : ''}`, 'aria-hidden': 'true' },
        icon('bean', { size: 18, stroke: 1.6, fill: n <= level ? 'currentColor' : 'none' }),
      ),
    ),
  );
}

/** Thang đo bốn trục (độ đậm, chua hoặc chát, hậu ngọt, độ thơm), mỗi trục năm chấm. */
export function tasteMeter(product) {
  const profile = product.profile;
  if (!profile) return null;
  const kind = product.category === 'tra' ? 'tra' : 'ca-phe';
  return h(
    'dl',
    { class: 'taste-meter' },
    TASTE_AXES.flatMap(([axis]) => {
      const value = profile[axis] ?? 0;
      return [
        h('dt', null, axisLabel(axis, kind)),
        h(
          'dd',
          { role: 'img', 'aria-label': `${value} trên 5` },
          [1, 2, 3, 4, 5].map((n) => h('i', { class: n <= value ? 'is-on' : '' })),
        ),
      ];
    }),
  );
}

/** Các mùi vị nhận ra khi uống, mỗi mùi một biểu tượng riêng. */
export function flavorChips(notes = []) {
  if (!notes.length) return null;
  return h(
    'ul',
    { class: 'flavors' },
    notes.map((key) => h('li', { class: 'ic-host' }, icon(key, { size: 22, stroke: 1.5 }), h('span', null, FLAVORS[key] ?? key))),
  );
}

/** Thẻ công thức pha: biểu tượng, tỷ lệ, nhiệt độ, thời gian và mẹo ngắn. */
export function brewCards(keys = []) {
  const cards = keys.map((key) => BREWS[key]).filter(Boolean);
  if (!cards.length) return null;
  const iconOf = { phin: 'phin', pour: 'pour', lanh: 'ice', loc: 'dripbag', am: 'teapot' };
  return h(
    'div',
    { class: 'brew-cards' },
    keys
      .filter((k) => BREWS[k])
      .map((key) => {
        const b = BREWS[key];
        return h(
          'article',
          { class: 'brew-card ic-host' },
          h('span', { class: 'brew-ic' }, icon(iconOf[key] ?? 'cup', { size: 30, stroke: 1.5 })),
          h(
            'div',
            null,
            h('h3', null, b.label),
            h('p', { class: 'brew-tip' }, b.tip),
            h(
              'ul',
              { class: 'brew-facts' },
              h('li', null, icon('scale', { size: 16 }), b.ratio),
              h('li', null, icon('thermo', { size: 16 }), b.temp),
              h('li', null, icon('clock', { size: 16 }), b.time),
            ),
          ),
        );
      }),
  );
}
