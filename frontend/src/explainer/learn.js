// Trang "Cơ chế": đọc các chương Markdown trong docs/co-che. Ảnh sơ đồ lấy từ docs/diagrams.

import { marked } from 'marked';

import { h } from '../common/dom.js';
import { diagramUrl } from './assets.js';
import { openZoom } from './zoom.js';

const modules = import.meta.glob('../../../docs/co-che/*.md', { query: '?raw', import: 'default', eager: true });

const CHAPTERS = Object.entries(modules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, source]) => ({
    id: path.split('/').pop().replace(/\.md$/, ''),
    title: /^#\s+(.+)$/m.exec(source)?.[1] ?? path,
    source,
  }));

/** Đổi ảnh tham chiếu ../diagrams/x.svg thành URL đã build, bọc trong <figure> có chú thích. */
function enhance(article, onZoom) {
  for (const img of article.querySelectorAll('img')) {
    const match = /diagrams\/([^/]+)\.(svg|png)$/.exec(img.getAttribute('src') ?? '');
    if (match) img.src = diagramUrl(match[1], match[2]);
    img.loading = 'lazy';

    const figure = h('figure', { class: 'figure' });
    const caption = h('figcaption', null, img.alt);
    const button = h('button', {
      type: 'button',
      class: 'figure-open',
      'aria-label': `Xem lớn: ${img.alt}`,
      onClick: () => onZoom(img.src, img.alt, match?.[1]),
    });
    const parent = img.parentElement;
    button.append(img);
    figure.append(button, caption);
    if (parent?.tagName === 'P' && parent.children.length === 1 && !parent.textContent.trim()) parent.replaceWith(figure);
    else parent.append(figure);
  }
  for (const table of article.querySelectorAll('table')) {
    const wrap = h('div', { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng, cuộn ngang nếu cần' });
    table.replaceWith(wrap);
    wrap.append(table);
  }
  for (const a of article.querySelectorAll('a[href^="http"]')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
}

export function mountLearn(root, chapterId) {
  const index = Math.max(
    0,
    CHAPTERS.findIndex((c) => c.id === chapterId),
  );
  const chapter = CHAPTERS[index];

  const toc = h(
    'nav',
    { class: 'toc', 'aria-label': 'Các chương' },
    h('p', { class: 'toc-title' }, 'Các chương'),
    h(
      'ol',
      null,
      CHAPTERS.map((c, i) => h('li', null, h('a', { href: `#/co-che/${c.id}`, 'aria-current': i === index ? 'page' : null }, c.title))),
    ),
  );

  const article = h('article', { class: 'prose' });
  article.innerHTML = marked.parse(chapter.source); // nội dung do chính dự án viết, không phải dữ liệu người dùng
  enhance(article, (src, title, id) =>
    openZoom({
      src,
      title,
      downloads: id
        ? [
            { label: 'Tải SVG', href: diagramUrl(id, 'svg'), download: `${id}.svg` },
            { label: 'Tải PNG', href: diagramUrl(id, 'png'), download: `${id}.png` },
          ]
        : [],
    }),
  );

  const prev = CHAPTERS[index - 1];
  const next = CHAPTERS[index + 1];
  const pager = h(
    'nav',
    { class: 'pager', 'aria-label': 'Chuyển chương' },
    prev ? h('a', { href: `#/co-che/${prev.id}` }, h('small', null, 'Chương trước'), prev.title) : h('span'),
    next ? h('a', { class: 'is-next', href: `#/co-che/${next.id}` }, h('small', null, 'Chương tiếp'), next.title) : h('span'),
  );

  root.append(h('div', { class: 'learn' }, toc, h('div', { class: 'learn-main' }, article, pager)));
  window.scrollTo({ top: 0 });
  document.title = `${chapter.title} | Sau nút Thanh toán`;
  return () => {
    document.title = 'Sau nút Thanh toán';
  };
}
