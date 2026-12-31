// Unit tests for the home tile photo rules (run with `npm test`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeTilePhotos, tilePhotoKey } from '../src/lib/hubTiles.ts';

test('a city photo wins over the every-city photo', () => {
  const m = mergeTilePhotos([
    { section: 'property', image_url: 'https://cdn.example/all.jpg', city_id: null },
    { section: 'property', image_url: 'https://cdn.example/city.jpg', city_id: 'c1' },
    { section: 'food', image_url: 'https://cdn.example/food.jpg', city_id: null },
  ]);
  assert.equal(m.property, 'https://cdn.example/city.jpg');
  assert.equal(m.food, 'https://cdn.example/food.jpg');
});

test('only https photos are used', () => {
  assert.deepEqual(mergeTilePhotos([{ section: 'property', image_url: 'http://x/p.jpg', city_id: 'c1' }, { section: 'food', image_url: null, city_id: null }]), {});
});

test('second-hand key', () => {
  assert.equal(tilePhotoKey('second'), 'second_hand');
  assert.equal(tilePhotoKey('property'), 'property');
});
