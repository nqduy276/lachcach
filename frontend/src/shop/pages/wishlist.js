import { h } from '../../common/dom.js';
import { productById } from '../state/catalog-store.js';
import { store } from '../state/store.js';
import { productCard } from '../ui/components.js';
import { icon } from '../ui/icons.js';

export const title = 'Yêu thích';

export function mount(root) {
  const holder = h('section', { class: 'wrap catalog' });
  root.append(holder);

  const paint = () => {
    const items = store.get().wishlist.map(productById).filter(Boolean);
    holder.replaceChildren(
      h(
        'header',
        { class: 'catalog-head' },
        h('h1', null, 'Yêu thích'),
        h('p', { class: 'muted' }, items.length ? `${items.length} sản phẩm bạn đã lưu.` : ''),
      ),
      items.length
        ? h(
            'div',
            { class: 'grid' },
            items.map((p) => productCard(p)),
          )
        : h(
            'div',
            { class: 'empty-state' },
            icon('heart', { size: 56, stroke: 1.3 }),
            h('h2', null, 'Chưa có món nào'),
            h('p', null, 'Bấm hình trái tim trên sản phẩm để lưu lại xem sau.'),
            h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng'),
          ),
    );
  };
  paint();
  // Bỏ tim ở trang này thì món đó biến mất khỏi danh sách.
  let count = store.get().wishlist.length;
  return store.subscribe((s) => {
    if (s.wishlist.length !== count) {
      count = s.wishlist.length;
      paint();
    }
  });
}
