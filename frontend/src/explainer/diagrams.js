// Trang "Sơ đồ": thư viện mọi sơ đồ trong docs/diagrams, mỗi sơ đồ có bản SVG, PNG và mã Mermaid.

import { h } from '../common/dom.js';
import { DIAGRAMS } from '../data/diagramCatalog.js';
import { diagramUrl, workflowsUrl } from './assets.js';
import { openZoom } from './zoom.js';

export function mountDiagrams(root) {
  const cards = DIAGRAMS.map((d) => {
    const svg = diagramUrl(d.id, 'svg');
    const downloads = [
      { label: 'Tải SVG', href: svg, download: `${d.id}.svg` },
      { label: 'Tải PNG', href: diagramUrl(d.id, 'png'), download: `${d.id}.png` },
      { label: 'Mã Mermaid', href: diagramUrl(d.id, 'mmd'), download: `${d.id}.mmd` },
    ];
    return h(
      'article',
      { class: 'diagram-card' },
      h(
        'button',
        { type: 'button', class: 'diagram-thumb', 'aria-label': `Xem lớn: ${d.title}`, onClick: () => openZoom({ src: svg, title: d.title, downloads }) },
        h('img', { src: svg, alt: d.title, loading: 'lazy' }),
      ),
      h(
        'div',
        { class: 'diagram-meta' },
        h('p', { class: 'diagram-kind' }, d.kind, d.generated && ' (sinh từ mã nguồn)'),
        h('h3', null, d.title),
        h('p', null, d.about),
      ),
      h(
        'div',
        { class: 'diagram-links' },
        downloads.map((x) => h('a', { href: x.href, download: x.download }, x.label)),
      ),
    );
  });

  root.append(
    h(
      'section',
      { class: 'page' },
      h(
        'header',
        { class: 'page-head' },
        h('h1', null, 'Sơ đồ và workflow'),
        h(
          'p',
          null,
          'Mỗi sơ đồ có ba bản để chèn vào báo cáo hoặc slide: SVG (vector, phóng to không vỡ), PNG (độ phân giải cao) và mã Mermaid (mở ở mermaid.live để chỉnh sửa). Các sơ đồ tuần tự, sơ đồ trạng thái và sơ đồ dòng tiền được sinh trực tiếp từ mã nguồn của demo nên luôn khớp với những gì bạn thấy khi chạy.',
        ),
      ),
      h('div', { class: 'diagram-grid' }, cards),
      h(
        'aside',
        { class: 'workflow-note' },
        h('h2', null, 'Workflow dạng bảng'),
        h(
          'p',
          null,
          'Bảng từng bước của mọi phương thức, gồm cả các nhánh lỗi (OTP sai, hết số dư, khách hủy, QR hết hạn), ai gửi ai, vì sao bước đó tồn tại và sự kiện trạng thái đi kèm.',
        ),
        h('a', { class: 'btn', href: workflowsUrl(), download: 'WORKFLOWS.md' }, 'Tải WORKFLOWS.md'),
      ),
    ),
  );
}
