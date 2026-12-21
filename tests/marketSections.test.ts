// Unit tests for the Property and Second-hand page rules (run with `npm test`). Same cases as the app's SectionTextTest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chipOn, itemFacts, lakhPrice, postedAgo, postTitle, propertyFacts, propertyLabel, propertyQuickChips, secondHandLabel, toggleChip,
} from '../src/lib/marketSections.ts';

const emptyFilter = () => ({ minPrice: null, maxPrice: null, attrs: {} as Record<string, string[]>, sellerType: null, radiusKm: 25, sort: 'auto' });

test('posted ago', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  assert.equal(postedAgo('2026-12-21T11:59:30.123+00:00', now), 'Just now');
  assert.equal(postedAgo('2026-12-21T11:20:00+00:00', now), '40 min ago');
  assert.equal(postedAgo('2026-12-21 09:00:00+00', now), '3 h ago');
  assert.equal(postedAgo('2026-12-20T10:00:00Z', now), '1 day ago');
  assert.equal(postedAgo('2026-12-16T12:00:00Z', now), '5 days ago');
  assert.equal(postedAgo(null, now), '');
  assert.equal(postedAgo('bad', now), '');
});

test('item facts', () => {
  assert.equal(itemFacts({ condition: null, attrs: { year: '2019', km_driven: '25000', owners: '1st owner', brand: 'Hero' } }), '2019 · 25,000 km · 1st owner');
  assert.equal(itemFacts({ condition: 'like_new', attrs: { brand: 'Samsung', storage: '128 GB' } }), 'Samsung · 128 GB · Like new');
  assert.equal(itemFacts({ condition: null, attrs: { item_type: 'Gear cycle' } }), 'Gear cycle');
  assert.equal(itemFacts({ condition: null, attrs: {} }), null);
});

test('property facts', () => {
  assert.equal(propertyFacts({ attrs: { bhk: '2 BHK', area_sqft: '850', furnishing: 'Semi-furnished', rent_to: 'Family' } }), '2 BHK · 850 sq ft · Semi-furnished');
  assert.equal(propertyFacts({ attrs: { bhk: '2 BHK', furnishing: 'Unfurnished', rent_to: 'Family' } }), '2 BHK · Family');
  assert.equal(propertyFacts({ attrs: { plot_type: 'Residential plot', area: '1200', area_unit: 'Sq ft' } }), 'Residential plot · 1,200 sq ft');
  assert.equal(propertyFacts({ attrs: { for_whom: 'Boys', sharing: '2 sharing', food_included: 'Yes' } }), 'Boys · 2 sharing · Food included');
});

test('quick chips add and remove only their part', () => {
  const chips = propertyQuickChips('rent_house');
  const under = chips.find((c) => c.label === 'Under ₹8,000')!;
  const owner = chips.find((c) => c.label === 'Owner only')!;
  let f = emptyFilter();
  f = toggleChip(under, f); f = toggleChip(owner, f);
  assert.equal(f.maxPrice, 8000);
  assert.deepEqual(f.attrs.poster_type, ['Owner']);
  assert.ok(chipOn(under, f) && chipOn(owner, f));
  f = toggleChip(owner, f);
  assert.ok(!chipOn(owner, f));
  assert.ok(chipOn(under, f));
  assert.ok(!('poster_type' in f.attrs));
  assert.equal(propertyQuickChips(null).length, 0);
});

test('labels', () => {
  assert.equal(secondHandLabel('veh_two', 'Bikes & Scooters'), 'Bikes');
  assert.equal(secondHandLabel('new_slug', 'Something new'), 'Something new');
  assert.equal(propertyLabel('sale_house', 'Houses & Flats (Sale)'), 'Buy house');
  assert.equal(postTitle('item'), 'Sell an item');
  assert.equal(postTitle('property'), 'Post a property');
});

test('lakh prices', () => {
  assert.equal(lakhPrice(2_800_000, 'once'), '₹28 lakh');
  assert.equal(lakhPrice(395_000, 'once'), '₹3.95 lakh');
  assert.equal(lakhPrice(12_000_000, 'once'), '₹1.2 crore');
  assert.equal(lakhPrice(95_000, 'once'), null);
  assert.equal(lakhPrice(150_000, 'month'), null);
});
