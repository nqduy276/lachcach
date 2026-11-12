// Danh mục và dữ liệu mẫu trong cơ sở dữ liệu: bổ sung ảnh và SKU cho cơ sở dữ liệu cũ mà không mất chỉnh sửa của quản trị, đánh giá mẫu có cờ.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openDb } from '#database/connection.js';
import { getProduct, saveProduct, seedProducts } from '#database/repositories/index.js';
import { clearDemo, seedDemo } from '#database/seeds/demo.js';
import { PRODUCTS } from '#shared/data/catalog.js';

import { start } from './helpers.js';

test('nạp danh mục: cơ sở dữ liệu cũ nhận ảnh và SKU mới nhưng giữ giá do quản trị sửa', () => {
  const db = openDb(':memory:');
  const robusta = PRODUCTS.find((p) => p.id === 'ca-phe-robusta');
  const { photos: _p, sku: _s, ...old } = robusta;
  saveProduct(db, { ...old, priceVnd: 199_000, stock: 7 });
  assert.equal(getProduct(db, 'ca-phe-robusta').photos, undefined);

  seedProducts(db, PRODUCTS);
  const after = getProduct(db, 'ca-phe-robusta');
  assert.equal(after.priceVnd, 199_000, 'giá quản trị đã sửa phải được giữ');
  assert.equal(after.stock, 7);
  assert.equal(after.sku, robusta.sku);
  assert.equal(after.photos.length, robusta.photos.length);
});

test('nạp danh mục: ảnh do quản trị đặt không bị ghi đè', () => {
  const db = openDb(':memory:');
  seedProducts(db, PRODUCTS);
  const mine = [{ src: '/uploads/0123456789abcdef', alt: 'ảnh của tôi' }];
  saveProduct(db, { ...getProduct(db, 'tra-sen'), photos: mine });
  seedProducts(db, PRODUCTS);
  assert.deepEqual(getProduct(db, 'tra-sen').photos, mine);
});

test('nạp danh mục: ảnh đóng gói sẵn đã đổi thì được thay mới, ảnh quản trị tải lên vẫn đứng đầu', () => {
  const db = openDb(':memory:');
  seedProducts(db, PRODUCTS);
  const sen = PRODUCTS.find((p) => p.id === 'tra-sen');
  const mine = { src: '/uploads/0123456789abcdef', alt: 'ảnh của tôi' };
  saveProduct(db, { ...getProduct(db, 'tra-sen'), photos: [mine, { src: 'products/da-xoa.jpg', alt: 'ảnh cũ' }] });

  seedProducts(db, PRODUCTS);
  assert.deepEqual(getProduct(db, 'tra-sen').photos, [mine, ...sen.photos]);
});

test('dữ liệu mẫu: đánh giá mẫu mang cờ sample, hiện điểm trên danh sách, và xóa sạch cùng dữ liệu mẫu', async () => {
  const s = await start();
  try {
    const result = seedDemo(s.db, {});
    assert.ok(result.reviews > 0);
    const list = (await s.call('GET', '/api/products')).json.products;
    const rated = list.find((p) => p.rating);
    assert.ok(rated.rating.count >= 1 && rated.rating.avg >= 1 && rated.rating.avg <= 5);
    assert.ok(rated.sold > 0);
    const reviews = (await s.call('GET', `/api/products/${rated.id}/reviews`)).json;
    assert.ok(reviews.reviews.every((r) => r.sample === true));
    assert.equal(reviews.canReview, false);

    assert.equal(clearDemo(s.db).reviews, result.reviews);
    const after = (await s.call('GET', `/api/products/${rated.id}`)).json.product;
    assert.equal(after.rating, undefined);
  } finally {
    await s.close();
  }
});
