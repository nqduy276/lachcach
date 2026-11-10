// Vị trí các thư mục của dự án, để mọi công cụ trong scripts/ dùng chung và không phải tự đếm "../".
//   web/        mã nguồn chạy được: frontend/ backend/ api/ database/ shared/ docs/ tests/ scripts/
//   bao-cao/    báo cáo LaTeX và PDF
//   slides/     bộ slide (PPTX, PDF, mã dựng)
//   tai-lieu/   ảnh chụp giao diện, checklist, kịch bản video, tài liệu kiến trúc
//   nop-bai/    bài nộp gom lại (sinh ra bằng npm run nop-bai)

import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = resolve(WEB, '..');

export const DIRS = {
  web: WEB,
  repo: REPO,
  report: join(REPO, 'bao-cao'),
  slides: join(REPO, 'slides'),
  docs: join(REPO, 'tai-lieu'),
  shots: join(REPO, 'tai-lieu', 'anh-chup'),
  submission: join(REPO, 'nop-bai'),
  mechanisms: join(WEB, 'docs'),
  diagrams: join(WEB, 'docs', 'diagrams'),
};
