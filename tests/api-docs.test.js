// Tài liệu API (api/README.md) phải nhắc tới mọi tuyến đã đăng ký, và không nhắc tuyến không còn tồn tại.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createApp } from '#backend/app.js';

const readme = readFileSync(new URL('../api/README.md', import.meta.url), 'utf8');
const registered = createApp().routes();

test('tài liệu API: mọi tuyến đã đăng ký đều được mô tả', () => {
  const missing = registered.filter((r) => !readme.includes(`${r.method} ${r.pattern}`)).map((r) => `${r.method} ${r.pattern}`);
  assert.deepEqual(missing, [], `Tuyến chưa có trong api/README.md:\n${missing.join('\n')}`);
});

test('tài liệu API: không mô tả tuyến không còn tồn tại', () => {
  const known = new Set(registered.map((r) => `${r.method} ${r.pattern}`));
  const documented = [...readme.matchAll(/`((?:GET|POST|PUT|PATCH|DELETE) \/[^\s`?]*)/g)].map((m) => m[1]);
  const stale = documented.filter((d) => !known.has(d));
  assert.deepEqual(stale, [], `Tuyến có trong tài liệu nhưng không có trong mã:\n${stale.join('\n')}`);
});
