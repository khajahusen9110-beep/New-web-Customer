// Unit tests for the Stores v2 rules (run with `npm test`; Node 22's built-in test runner).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addRecentSearch, applyShopFilters, buildStoreSlots, canOrderWhileClosed, discountPercent, freeDeliveryLeft, matchShops,
  noteWithMissingChoice, opensLabel, productMatches, scheduledHint, storeEtaLabel,
} from '../src/lib/storesRules.ts';

// 20 Dec 2026, 10:00 PM India time (16:30 UTC)
const now = Date.parse('2026-12-20T16:30:00Z');
const cfg = { express_enabled: true, express_extra_fee: 0, scheduled_enabled: true, scheduled_discount: 0, slot_first_hour: 8, slot_last_hour: 21, slot_minutes: 120, lead_minutes: 120, max_days: 2 };

test('opening time text: today, tomorrow, weekday, usual, unknown, city closed', () => {
  assert.equal(opensLabel({ open_state: 'closed', opens_at: '2026-12-21T01:30:00+00:00' }, now), 'Opens tomorrow at 7 AM');
  assert.equal(opensLabel({ open_state: 'closed', opens_at: '2026-12-21T02:00:00.5+00:00', opens_usual: true }, now), 'Usually opens tomorrow at 7:30 AM');
  assert.equal(opensLabel({ open_state: 'closed', opens_at: '2026-12-20T17:30:00Z' }, now), 'Opens at 11 PM');
  assert.equal(opensLabel({ open_state: 'closed', opens_at: '2026-12-23T01:30:00Z' }, now), 'Opens Wed at 7 AM');
  assert.equal(opensLabel({ open_state: 'closed', opens_at: null }, now), null);
  assert.equal(opensLabel({ open_state: 'open' }, now), null);
  assert.equal(opensLabel({ open_state: 'city_closed' }, now), 'Shops are closed in your city right now');
});

test('a closed shop takes orders for later only with Scheduled delivery, after it opens', () => {
  const closed = { open_state: 'closed', opens_at: '2026-12-21T01:30:00+00:00' };
  assert.equal(canOrderWhileClosed(cfg, closed, now), true);
  assert.equal(scheduledHint(cfg, closed, now), 'Tomorrow, 8 AM - 10 AM');
  assert.equal(scheduledHint(cfg, { open_state: 'closed', opens_at: '2026-12-21T05:30:00Z' }, now), 'Tomorrow, 12 PM - 2 PM');
  assert.equal(canOrderWhileClosed({ ...cfg, scheduled_enabled: false }, closed, now), false);
  assert.equal(canOrderWhileClosed(cfg, { open_state: 'city_closed' }, now), false);
  assert.equal(canOrderWhileClosed(null, closed, now), false);
  assert.equal(buildStoreSlots(cfg, now)[0].label, 'Tomorrow');
});

test('delivery time window', () => {
  assert.equal(storeEtaLabel(10, 2), '25-35 min');
  assert.equal(storeEtaLabel(null, 0), '15-25 min');
  assert.equal(storeEtaLabel(10, null), null);
  assert.equal(storeEtaLabel(500, 100), '120-130 min');
});

const shop = (id: string, open: boolean, km: number | null) => ({ store_id: id, name: `Shop ${id}`, banner_url: null, address: null, category_id: 'c', category_name: 'Kirana', category_name_kn: null, distance_km: km, is_open: open, is_nearest: false });

test('shop filters combine; nearest only reorders', () => {
  const list = [shop('a', true, 3), shop('b', false, 1), shop('c', true, 0.5)];
  const info = {
    a: { store_id: 'a', avg_rating: 4.5, review_count: 10, free_delivery: true, free_over: 199 },
    b: { store_id: 'b', avg_rating: 4.8, review_count: 2, free_delivery: false, free_over: null },
    c: { store_id: 'c', avg_rating: 3.9, review_count: 30, free_delivery: false, free_over: null },
  };
  assert.deepEqual(applyShopFilters(list, info, ['open'], []).map((s) => s.store_id), ['a', 'c']);
  assert.deepEqual(applyShopFilters(list, info, ['free'], []).map((s) => s.store_id), ['a']);
  assert.deepEqual(applyShopFilters(list, info, ['rated4'], []).map((s) => s.store_id), ['a']);
  assert.deepEqual(applyShopFilters(list, info, ['nearest'], []).map((s) => s.store_id), ['c', 'b', 'a']);
  assert.deepEqual(applyShopFilters(list, info, ['mine'], ['b']).map((s) => s.store_id), ['b']);
});

test('free delivery, recent searches, matching, discount', () => {
  assert.equal(freeDeliveryLeft(159, 199), 40);
  assert.equal(freeDeliveryLeft(199, 199), null);
  assert.equal(freeDeliveryLeft(10, null), null);
  assert.deepEqual(addRecentSearch(['atta', 'milk'], 'Milk'), ['Milk', 'atta']);
  assert.deepEqual(addRecentSearch(['x'], ' a '), ['x']);
  assert.equal(addRecentSearch(Array.from({ length: 8 }, (_, i) => `item${i}`), 'new').length, 8);
  const list = [{ ...shop('a', true, 1), name: 'Sri Balaji Kirana' }, { ...shop('b', true, 1), name: 'Fresh Veg', category_name: 'Sabzi' }];
  assert.deepEqual(matchShops(list, 'balaji').map((s) => s.store_id), ['a']);
  assert.deepEqual(matchShops(list, 'sabzi').map((s) => s.store_id), ['b']);
  assert.deepEqual(matchShops(list, 'b'), []);
  const p = { name: 'Toor Dal', name_kn: 'ತೊಗರಿ ಬೇಳೆ', brand: 'Tata' };
  assert.ok(productMatches(p, 'dal') && productMatches(p, 'ತೊಗರಿ') && productMatches(p, 'tata'));
  assert.ok(!productMatches(p, 'rice'));
  assert.equal(discountPercent(45, 50), 10);
  assert.equal(discountPercent(45, null), 0);
});

test('the "item not available" choice goes first in the shop note', () => {
  assert.equal(noteWithMissingChoice(' ', 'call'), 'If an item is not available: please call me');
  assert.equal(noteWithMissingChoice('Ring the bell', 'remove'), 'If an item is not available: remove it from the order\nRing the bell');
  assert.equal(noteWithMissingChoice(null, null), null);
});
