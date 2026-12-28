import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundleFor, bundleText, flashFor, lineOffer, pickItems, pushRecent, ratingText, salePrice, timeLeft, type StorefrontExtras } from '../src/storefront/offers.ts';

const now = Date.parse('2026-12-30T10:00:00Z');
const later = '2026-12-30T12:15:00Z';
const ex: StorefrontExtras = {
  flash_sales: [
    { id: 'f1', title: 'Jamun sale', percent: 10, product_ids: ['jam'], ends_at: later },
    { id: 'f2', title: 'All 5', percent: 5, product_ids: [], ends_at: later },
    { id: 'f3', title: 'Over', percent: 50, product_ids: [], ends_at: '2026-12-30T09:00:00Z' },
  ],
  bundles: [{ id: 'b1', title: 'Buy 2 get 1 free', buy: 2, get: 1, product_ids: ['naan'], ends_at: null }],
  ratings: { naan: { avg: 4.25, count: 8 } },
  store_rating: null,
  reviews: [],
  loyalty: null,
  referral: null,
};

test('the best running sale counts, an ended one does not', () => {
  assert.equal(flashFor(ex, 'jam', now)?.id, 'f1');
  assert.equal(flashFor(ex, 'rice', now)?.id, 'f2');
  assert.equal(flashFor({ ...ex, flash_sales: [ex.flash_sales[2]] }, 'rice', now), null);
});

test('buy X get Y, same rule as the server', () => {
  assert.equal(bundleFor(ex, 'naan', now)?.id, 'b1');
  assert.equal(bundleText({ buy: 2, get: 1 }), 'Buy 2 get 1 free');
  // 3 naan at 40: one free (40) beats 5% (6)
  assert.equal(lineOffer(ex, 'naan', 40, 3, now), 40);
  // 2 naan: no free one yet, the 5% sale counts
  assert.equal(lineOffer(ex, 'naan', 40, 2, now), 4);
  // 3 jamun at 33.33: 10% = 10.00 (paise)
  assert.equal(lineOffer(ex, 'jam', 33.33, 3, now), 10);
});

test('sale price and words', () => {
  assert.equal(salePrice(199, 10), 179.1);
  assert.equal(timeLeft(later, now), '2h 15m left');
  assert.equal(timeLeft('2026-12-30T10:20:00Z', now), '20m left');
  assert.equal(timeLeft('2026-12-30T10:00:30Z', now), 'ends soon');
  assert.equal(ratingText(ex.ratings.naan), '★ 4.3 (8)');
  assert.equal(ratingText(null), null);
});

test('recently viewed: newest first, no repeats, at most 12', () => {
  assert.deepEqual(pushRecent(['a', 'b', 'c'], 'b'), ['b', 'a', 'c']);
  assert.equal(pushRecent(Array.from({ length: 12 }, (_, i) => String(i)), 'x').length, 12);
  const items = [{ id: 'a' }, { id: 'b' }] as never[];
  assert.deepEqual(pickItems(items, ['b', 'gone', 'a']).map((i: { id: string }) => i.id), ['b', 'a']);
});

test('wholesale rate by quantity', async () => {
  const { bulkUnit, bulkText } = await import('../src/storefront/offers.ts');
  const tiers = [{ min_qty: 25, price: 50 }, { min_qty: 10, price: 55 }];
  assert.equal(bulkUnit(tiers, 5), null);
  assert.equal(bulkUnit(tiers, 10), 55);
  assert.equal(bulkUnit(tiers, 30), 50);
  assert.equal(bulkUnit(undefined, 30), null);
  assert.equal(bulkText(tiers), '10+ Rs 55 each · 25+ Rs 50 each');
  assert.equal(bulkText([{ min_qty: 3, price: 9.5 }]), '3+ Rs 9.50 each');
});
