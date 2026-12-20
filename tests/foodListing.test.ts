// Unit tests for the food listing rules (run with `npm test`; Node 22's built-in test runner).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FOOD_FILTERS,
  applyFoodListFilters,
  deliveryEtaLabel,
  distanceLabel,
  filterMenuItems,
  foodFiltersActive,
  foodFiltersCount,
  hotelDistancesKm,
  matchesDishQuery,
  newlyReachedMilestones,
  offerMilestones,
  priceTierLabel,
  unlockNudgeText,
  vegFlagOf,
  vegOnly,
} from '../src/lib/foodListing.ts';

type V = { id: string; name: string; effective_price_tier?: 'luxury' | 'medium' | 'low_budget' | null; latitude?: number | null; longitude?: number | null };
const hotels: V[] = [
  { id: 'a', name: 'Annapurna', effective_price_tier: 'low_budget', latitude: 15.77, longitude: 76.76 },
  { id: 'b', name: 'Bawarchi', effective_price_tier: 'medium', latitude: 15.78, longitude: 76.77 },
  { id: 'c', name: 'Crown Palace', effective_price_tier: 'luxury', latitude: 15.9, longitude: 76.9 },
  { id: 'd', name: 'Dosa Corner', effective_price_tier: null, latitude: null, longitude: null },
];
const ratings = { a: 3.8, b: 4.4, c: 4.7 };
const open = new Set(['a', 'b', 'd']);
const isOpen = (v: V) => open.has(v.id);
const run = (f: Partial<typeof DEFAULT_FOOD_FILTERS>, dist: Record<string, number> = {}, fav: string[] = []) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  applyFoodListFilters(hotels as any, { ...DEFAULT_FOOD_FILTERS, ...f }, ratings, dist, fav, isOpen as any).map((v) => v.id);

test('relevance keeps the given order', () => {
  assert.deepEqual(run({}), ['a', 'b', 'c', 'd']);
  assert.equal(foodFiltersActive(DEFAULT_FOOD_FILTERS), false);
});

test('rating 4.0+, open now, nearby and favourites filter', () => {
  assert.deepEqual(run({ ratingFourPlus: true }), ['b', 'c']);
  assert.deepEqual(run({ openNow: true }), ['a', 'b', 'd']);
  assert.deepEqual(run({ nearby: true }, { a: 1.2, b: 3.5, c: 2 }), ['a', 'c']);
  assert.deepEqual(run({ favouritesOnly: true }, {}, ['c', 'a']), ['a', 'c']);
  assert.equal(foodFiltersCount({ ...DEFAULT_FOOD_FILTERS, openNow: true, sort: 'rating' }), 2);
});

test('sorts keep closed restaurants last', () => {
  assert.deepEqual(run({ sort: 'rating' }), ['b', 'a', 'd', 'c']);
  assert.deepEqual(run({ sort: 'cost_low' }), ['a', 'b', 'd', 'c']);
  assert.deepEqual(run({ sort: 'cost_high' }), ['b', 'd', 'a', 'c']);
  assert.deepEqual(run({ sort: 'distance' }, { a: 2, b: 1, c: 0.5 }), ['b', 'a', 'd', 'c']);
});

test('distances, labels and delivery estimate', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = hotelDistancesKm(hotels as any, { lat: 15.77, lng: 76.76 });
  assert.equal(d.a, 0);
  assert.ok(d.b > 1 && d.b < 2);
  assert.equal(d.d, undefined);
  assert.equal(distanceLabel(0.43), '400 m');
  assert.equal(distanceLabel(0.01), '50 m');
  assert.equal(distanceLabel(2.36), '2.4 km');
  assert.equal(deliveryEtaLabel(2.4), '25-30 min');
  assert.equal(deliveryEtaLabel(0), '15-20 min');
  assert.equal(deliveryEtaLabel(100), '90-95 min');
  assert.equal(deliveryEtaLabel(null), null);
  assert.equal(priceTierLabel('medium'), '₹₹ · Mid-range');
  assert.equal(priceTierLabel(null), null);
});

test('veg marks, veg mode and menu chips', () => {
  assert.equal(vegFlagOf(true, 'chicken'), true);
  assert.equal(vegFlagOf(null, 'Non-Veg'), false);
  assert.equal(vegFlagOf(null, 'pure veg'), true);
  assert.equal(vegFlagOf(null, 'spicy'), null);
  const items = [
    { id: '1', name: 'Paneer Tikka', description: 'Smoky cottage cheese', isVeg: true, isFeatured: true },
    { id: '2', name: 'Chicken Biryani', description: null, isVeg: false, isFeatured: true },
    { id: '3', name: 'Mystery Soup', description: null, isVeg: null, isFeatured: false },
  ];
  assert.deepEqual(vegOnly(items, true).map((p) => p.id), ['1']);
  assert.deepEqual(vegOnly(items, false).length, 3);
  assert.deepEqual(filterMenuItems(items, 'non_veg', false).map((p) => p.id), ['2']);
  assert.deepEqual(filterMenuItems(items, 'all', true).map((p) => p.id), ['1', '2']);
  assert.equal(matchesDishQuery(items[0], 'cheese'), true);
  assert.equal(matchesDishQuery(items[1], 'cheese'), false);
});

test('offer milestones and nudge', () => {
  const m = offerMilestones(199, { code: 'SND50', min_order_amount: 299 }, '50% OFF up to ₹100');
  assert.equal(m.length, 2);
  assert.deepEqual(newlyReachedMilestones(150, 210, m).map((x) => x.key), ['free_delivery']);
  assert.deepEqual(newlyReachedMilestones(150, 320, m).map((x) => x.key), ['free_delivery', 'coupon_SND50']);
  assert.deepEqual(newlyReachedMilestones(320, 150, m), []);
  assert.equal(unlockNudgeText(140, m), 'Add ₹59 more to unlock free delivery');
  assert.equal(unlockNudgeText(250, m), 'Add ₹49 more to unlock 50% OFF up to ₹100');
  assert.equal(unlockNudgeText(400, m), null);
  assert.equal(unlockNudgeText(0, m), null);
});
