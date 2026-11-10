// Trang Liên hệ: thông tin cửa hàng và biểu mẫu gửi tin nhắn (lưu vào cơ sở dữ liệu, chủ cửa hàng đọc ở khu quản trị).

import { h } from '../../common/dom.js';
import { api } from '../state/api.js';
import { storefront } from '../state/storefront.js';
import { textField, toast } from '../ui/components.js';

export const title = 'Liên hệ';

const row = (label, value, href) => value && h('div', null, h('dt', null, label), h('dd', null, href ? h('a', { href }, value) : value));

export function mount(root) {
  const form = { name: '', email: '', phone: '', message: '', website: '' };
  let errors = {};
  let state = 'idle'; // idle | sending | sent
  let failure = '';

  const paint = () => {
    const { profile } = storefront.get();
    const serverOn = document.documentElement.dataset.server === 'on';
    const bind = (key) => (e) => (form[key] = e.target.value);
    const info = h(
      'dl',
      { class: 'facts contact-facts' },
      row('Cửa hàng', profile.legalName || 'Lách Tách'),
      row('Địa chỉ', profile.address),
      row('Điện thoại', profile.phone, profile.phone && `tel:${profile.phone.replace(/\s/g, '')}`),
      row('Email', profile.email, profile.email && `mailto:${profile.email}`),
      row('Giờ làm việc', profile.hours),
      row('Mã số thuế', profile.taxId),
      row('Zalo', profile.zalo && 'Nhắn Zalo', profile.zalo),
      row('Facebook', profile.facebook && 'Trang Facebook', profile.facebook),
    );
    const formEl =
      state === 'sent'
        ? h('div', { class: 'banner admin-note', role: 'status' }, h('p', null, 'Đã gửi. Chúng tôi sẽ phản hồi qua email trong 24 giờ làm việc.'))
        : h(
            'form',
            {
              class: 'panel',
              novalidate: true,
              onSubmit: async (e) => {
                e.preventDefault();
                errors = {};
                if (!form.name.trim()) errors.name = 'Nhập họ tên.';
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Nhập email hợp lệ.';
                if (form.message.trim().length < 10) errors.message = 'Nội dung cần ít nhất 10 ký tự.';
                if (Object.keys(errors).length) return paint();
                state = 'sending';
                failure = '';
                paint();
                try {
                  await api.contact(form);
                  state = 'sent';
                } catch (error) {
                  state = 'idle';
                  failure = error.status === 429 ? 'Bạn gửi quá nhanh, hãy thử lại sau ít phút.' : error.message;
                  toast(failure);
                }
                paint();
              },
            },
            h('h2', null, 'Gửi tin nhắn'),
            failure && h('div', { class: 'banner is-bad', role: 'alert' }, h('p', null, failure)),
            textField('name', 'Họ và tên', { value: form.name, error: errors.name, autocomplete: 'name', onInput: bind('name') }),
            h(
              'div',
              { class: 'field-row' },
              textField('email', 'Email', { value: form.email, error: errors.email, type: 'email', autocomplete: 'email', onInput: bind('email') }),
              textField('phone', 'Số điện thoại (nếu có)', { value: form.phone, type: 'tel', autocomplete: 'tel', onInput: bind('phone') }),
            ),
            h(
              'div',
              { class: 'field' },
              h('label', { htmlFor: 'f-message' }, 'Nội dung'),
              h(
                'textarea',
                { id: 'f-message', name: 'message', rows: 5, maxLength: 1500, 'aria-invalid': errors.message ? 'true' : null, onInput: bind('message') },
                form.message,
              ),
              errors.message && h('p', { class: 'field-error' }, errors.message),
            ),
            h(
              'div',
              { class: 'hp', 'aria-hidden': 'true' },
              h('label', { htmlFor: 'f-website' }, 'Không điền ô này'),
              h('input', { id: 'f-website', name: 'website', tabIndex: -1, autocomplete: 'off', onInput: bind('website') }),
            ),
            h(
              'div',
              { class: 'actions' },
              h(
                'button',
                { type: 'submit', class: 'btn btn-primary btn-lg', disabled: state === 'sending' },
                state === 'sending' ? 'Đang gửi...' : 'Gửi tin nhắn',
              ),
            ),
          );
    root.replaceChildren(
      h(
        'section',
        { class: 'wrap contact-page' },
        h('h1', null, 'Liên hệ'),
        h('p', { class: 'lead' }, 'Hỏi về sản phẩm, đơn hàng, quà tặng số lượng lớn hoặc bất cứ điều gì. Chúng tôi trả lời trong 24 giờ làm việc.'),
        h(
          'div',
          { class: 'contact-grid' },
          info,
          serverOn ? formEl : h('p', { class: 'muted' }, 'Biểu mẫu cần máy chủ đang chạy. Hãy liên hệ qua thông tin bên trái.'),
        ),
      ),
    );
  };
  paint();
  return storefront.subscribe(paint);
}
