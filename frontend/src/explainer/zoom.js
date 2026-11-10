// Cửa sổ xem sơ đồ cỡ lớn (cuộn được) kèm liên kết tải về.

import { h } from '../common/dom.js';

export function openZoom({ src, title, downloads = [] }) {
  const dialog = h(
    'dialog',
    { class: 'zoom', 'aria-label': title, onClose: () => dialog.remove() },
    h(
      'header',
      { class: 'zoom-bar' },
      h('strong', null, title),
      h(
        'span',
        { class: 'zoom-actions' },
        downloads.map((d) => h('a', { class: 'btn btn-small btn-quiet', href: d.href, download: d.download }, d.label)),
        h('button', { type: 'button', class: 'btn btn-small', onClick: () => dialog.close() }, 'Đóng'),
      ),
    ),
    h('div', { class: 'zoom-scroll' }, h('img', { src, alt: title })),
  );
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  document.body.append(dialog);
  dialog.showModal();
}
