// Phần giao diện của cửa hàng bán thật mà kiểm thử được không cần trình duyệt: trạng thái đơn, ảnh sản phẩm và dữ liệu ghi nguồn ảnh.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { awaitingTransfer, isLiveOrder, liveStatus } from '#frontend/src/shop/logic/live-status.js';
import { photoUrl, productPhotos } from '#frontend/src/shop/ui/product-media.js';
import { PRODUCTS } from '#shared/data/catalog.js';

const order = (method, state, fulfillment = 'packing') => ({ fulfillment, payment: { method, state } });

test('trạng thái đơn bán thật: một câu cho khách và đúng màu nhãn', () => {
  assert.deepEqual(liveStatus(order('bank', 'REQUIRES_ACTION')), { label: 'Chờ chuyển khoản', tone: 'warn' });
  assert.deepEqual(liveStatus(order('bank', 'CAPTURED')), { label: 'Đã nhận tiền, đang chuẩn bị', tone: 'info' });
  assert.deepEqual(liveStatus(order('cod', 'REQUIRES_ACTION')), { label: 'Đang chuẩn bị hàng', tone: 'info' });
  assert.deepEqual(liveStatus(order('cod', 'REQUIRES_ACTION', 'shipped')), { label: 'Đang giao hàng', tone: 'info' });
  assert.deepEqual(liveStatus(order('cod', 'SETTLED', 'delivered')), { label: 'Đã giao', tone: 'ok' });
  assert.deepEqual(liveStatus(order('bank', 'CANCELLED', 'cancelled')), { label: 'Đã hủy', tone: 'bad' });
});

test('chỉ đơn chuyển khoản chưa thấy tiền và chưa giao mới "chờ chuyển khoản"', () => {
  assert.equal(awaitingTransfer(order('bank', 'REQUIRES_ACTION')), true);
  assert.equal(awaitingTransfer(order('bank', 'CAPTURED')), false);
  assert.equal(awaitingTransfer(order('cod', 'REQUIRES_ACTION')), false);
  assert.equal(awaitingTransfer(order('bank', 'REQUIRES_ACTION', 'cancelled')), false);
});

test('nhận ra đơn bán thật theo phương thức thanh toán', () => {
  assert.equal(isLiveOrder(order('cod', 'REQUIRES_ACTION')), true);
  assert.equal(isLiveOrder(order('bank', 'REQUIRES_ACTION')), true);
  assert.equal(isLiveOrder(order('card', 'AUTHORIZED')), false);
  assert.equal(isLiveOrder(null), false);
});

test('ảnh sản phẩm: chỉ nhận ảnh đóng gói sẵn hoặc ảnh đã tải lên, bỏ mọi đường dẫn lạ', () => {
  const photos = [
    { src: 'products/ca-phe-robusta-1.jpg' },
    { src: '/uploads/0123456789abcdef' },
    { src: 'javascript:alert(1)' },
    { src: 'https://evil.example/x.jpg' },
    { src: '//evil.example/x.jpg' },
    { src: 'products/../../secret.jpg' },
    { src: '/uploads/NOT-HEX' },
    { src: 'products/ok.svg' },
    null,
  ];
  assert.deepEqual(
    productPhotos({ photos }).map((p) => p.src),
    ['products/ca-phe-robusta-1.jpg', '/uploads/0123456789abcdef'],
  );
  assert.deepEqual(productPhotos({}), []);
  assert.equal(photoUrl('products/a.jpg'), './products/a.jpg');
  assert.match(photoUrl('/uploads/0123456789abcdef'), /\/uploads\/0123456789abcdef$/);
});

test('danh mục: mỗi ảnh có tệp thật, có tác giả, giấy phép và liên kết nguồn bấm được; mỗi sản phẩm có SKU riêng', () => {
  const skus = new Set();
  for (const p of PRODUCTS) {
    assert.match(p.sku, /^LT-[A-Z]{2}-\d{3}$/, `${p.id} thiếu SKU`);
    assert.ok(!skus.has(p.sku), `SKU trùng: ${p.sku}`);
    skus.add(p.sku);
    for (const photo of p.photos ?? []) {
      assert.ok(existsSync(new URL(`../../frontend/public/${photo.src}`, import.meta.url)), `${p.id}: thiếu tệp ${photo.src}`);
      assert.ok(photo.alt, `${p.id}: ảnh thiếu mô tả thay thế`);
      assert.ok(photo.credit?.author && photo.credit?.license, `${p.id}: ảnh thiếu tác giả hoặc giấy phép`);
      assert.match(photo.credit.page, /^https:\/\//, `${p.id}: liên kết nguồn phải là https`);
      assert.doesNotMatch(photo.credit.license, /\bNC\b|\bND\b/, `${p.id}: giấy phép không cho dùng thương mại hoặc chỉnh sửa`);
    }
  }
});
