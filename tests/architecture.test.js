// Giữ ranh giới giữa các lớp của mã nguồn: ai được phép import ai.
//
//   shared     chỉ import shared (mã thuần, chạy được cả ở trình duyệt lẫn Node)
//   database   shared, database
//   backend    shared, database, backend
//   frontend   shared, frontend (không bao giờ import máy chủ hay cơ sở dữ liệu)
//   api        backend, database, shared (chỉ là cổng vào cho Vercel)

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = {
  shared: ['shared'],
  database: ['shared', 'database'],
  backend: ['shared', 'database', 'backend'],
  frontend: ['shared', 'frontend'],
  api: ['shared', 'database', 'backend'],
};

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(js|mjs)$/.test(name) ? [path] : [];
  });

const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;

/** Lớp mà một câu import trỏ tới: qua bí danh (#shared/...) hoặc đường dẫn tương đối. */
function targetLayer(file, spec) {
  if (spec.startsWith('#')) return spec.slice(1).split('/')[0];
  if (spec.startsWith('.')) return relative(WEB, resolve(dirname(file), spec)).split(sep)[0];
  return null; // mô-đun có sẵn hoặc thư viện ngoài
}

for (const [layer, allowed] of Object.entries(ALLOWED)) {
  test(`kiến trúc: lớp ${layer} chỉ import ${allowed.join(', ')}`, () => {
    const violations = [];
    for (const file of files(join(WEB, layer))) {
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
        const target = targetLayer(file, spec);
        if (target && !allowed.includes(target)) violations.push(`${relative(WEB, file)} -> ${spec}`);
      }
    }
    assert.deepEqual(violations, [], `Import vượt ranh giới lớp:\n${violations.join('\n')}`);
  });
}

test('kiến trúc: mã chạy ở trình duyệt không dùng mô-đun của Node', () => {
  const offenders = [];
  for (const layer of ['frontend', 'shared']) {
    for (const file of files(join(WEB, layer))) {
      if (/vite\.config\.js$/.test(file)) continue;
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) if (spec.startsWith('node:')) offenders.push(`${relative(WEB, file)} -> ${spec}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('kiến trúc: SQL chỉ nằm ở lớp database (backend và api gọi kho truy vấn, không tự viết câu lệnh)', () => {
  const offenders = [];
  for (const layer of ['backend', 'api', 'frontend', 'shared']) {
    for (const file of files(join(WEB, layer))) {
      const text = readFileSync(file, 'utf8');
      if (/\bdb\.(prepare|exec)\(|\bdatabase\.(prepare|exec)\(/.test(text)) offenders.push(relative(WEB, file));
    }
  }
  assert.deepEqual(offenders, [], `Tệp tự viết SQL ngoài database/:\n${offenders.join('\n')}`);
});
