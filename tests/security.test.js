// Tiêu đề bảo mật: chính sách nội dung của máy chủ khớp với tệp _headers dùng cho hosting tĩnh, và trang giao diện có đủ tiêu đề.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { PAGE_CSP } from '#backend/http/core.js';

import { start } from './backend/helpers.js';

test('CSP của máy chủ khớp với frontend/public/_headers', () => {
  const headers = readFileSync(new URL('../frontend/public/_headers', import.meta.url), 'utf8');
  const line = headers.split('\n').find((l) => l.trim().startsWith('Content-Security-Policy:'));
  assert.equal(line.trim().replace('Content-Security-Policy: ', ''), PAGE_CSP);
  assert.ok(PAGE_CSP.includes('https://img.vietqr.io'), 'mã VietQR chuyển khoản cần được phép tải');
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(PAGE_CSP), 'không cho chạy mã nhúng trong trang');
});

test('trang giao diện do máy chủ phục vụ có CSP, nosniff và HSTS khi đi qua HTTPS', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lt-static-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>x</title>');
  const t = await start({ publicDir: dir });
  try {
    const res = await fetch(`${t.base}/`);
    assert.equal(res.headers.get('content-security-policy'), PAGE_CSP);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('strict-transport-security'), null);
    const secure = await fetch(`${t.base}/`, { headers: { 'x-forwarded-proto': 'https' } });
    assert.match(secure.headers.get('strict-transport-security'), /max-age=31536000/);
  } finally {
    await t.close();
  }
});
