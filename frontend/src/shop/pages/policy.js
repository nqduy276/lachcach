// Các trang chính sách của cửa hàng: đổi trả, vận chuyển, thanh toán, bảo mật, điều khoản, giải quyết khiếu nại.
// Thông tin cửa hàng (tên, địa chỉ, liên hệ, mã số thuế) lấy từ cài đặt của chủ cửa hàng.

import { h } from '../../common/dom.js';
import { fillPolicy, POLICIES, policyBySlug } from '../../data/policies.js';
import { storefront } from '../state/storefront.js';

export const title = 'Chính sách';

export function mount(root, { segments }) {
  const paint = () => {
    const { profile } = storefront.get();
    const policy = policyBySlug(segments[0]);
    const nav = h(
      'nav',
      { class: 'policy-nav', 'aria-label': 'Chính sách' },
      POLICIES.map((p) => h('a', { href: `#/chinh-sach/${p.slug}`, 'aria-current': p.slug === policy?.slug ? 'page' : null }, p.title)),
    );
    const body = policy
      ? [
          h('h1', null, policy.title),
          ...policy.sections.flatMap(([heading, items]) => [
            h('h2', null, heading),
            h(
              'ul',
              { class: 'plain' },
              items.map((t) => h('li', null, fillPolicy(t, profile))),
            ),
          ]),
        ]
      : [
          h('h1', null, 'Chính sách của cửa hàng'),
          h(
            'p',
            { class: 'lead' },
            'Những điều bạn cần biết trước khi mua: đổi trả, giao hàng, thanh toán, bảo mật và cách chúng tôi giải quyết khi có vấn đề.',
          ),
          h(
            'ul',
            { class: 'plain' },
            POLICIES.map((p) => h('li', null, h('a', { href: `#/chinh-sach/${p.slug}` }, p.title))),
          ),
        ];
    root.replaceChildren(
      h(
        'article',
        { class: 'wrap prose-page policy-page' },
        nav,
        ...body,
        h('p', { class: 'muted small' }, 'Cần hỗ trợ thêm? ', h('a', { href: '#/lien-he' }, 'Liên hệ cửa hàng'), '.'),
      ),
    );
    document.title = `${policy?.title ?? title} | Lách Tách`;
  };
  paint();
  return storefront.subscribe(paint);
}
