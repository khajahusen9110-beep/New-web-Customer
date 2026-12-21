// Unit tests for Online Deals words and parsing (run with `npm test`). They match the Android app's DealText.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endsLabel, headline, parseHome, rupees, toCard } from '../src/lib/dealsCore.ts';

test('home parsing drops empty shelves and keeps the switch', () => {
  assert.equal(parseHome({ enabled: false }).enabled, false);
  assert.equal(parseHome(null).enabled, false);
  const h = parseHome({
    enabled: true, total: 2, disclosure: '',
    categories: [{ id: 'mobiles', name: 'Mobiles', name_kn: null, icon: 'phone', color: '#2563EB', count: '2' }],
    stores: [], featured: [{ id: 'a', title: 'x', percent_off: '40.0', coupon_code: 'SAVE' }], ending_soon: [],
    shelves: [{ category_id: 'mobiles', name: 'Mobiles', deals: [{ id: 'b', title: 'Phone', deal_price: '999.50' }] }, { category_id: 'beauty', name: 'Beauty', deals: [] }],
  });
  assert.equal(h.shelves.length, 1);
  assert.equal(h.categories[0].count, 2);
  assert.equal(h.featured[0].percent_off, 40);
  assert.equal(h.featured[0].offer_type, 'coupon');
  assert.equal(h.shelves[0].deals[0].deal_price, 999.5);
  assert.ok(h.disclosure.length > 20);
});

test('cards keep only sensible percentages', () => {
  assert.equal(toCard({ id: 'x', title: 't', percent_off: 0 }).percent_off, null);
  assert.equal(toCard({ id: 'x', title: 't', percent_off: 100 }).percent_off, null);
  assert.equal(toCard({ id: 'x', title: 't', percent_off: 33.6 }).percent_off, 34);
});

test('words on cards', () => {
  assert.equal(rupees(129999), '₹1,29,999');
  assert.equal(rupees(0), null);
  assert.equal(endsLabel('2026-12-21', '2026-12-21'), 'Ends today');
  assert.equal(endsLabel('2026-12-22', '2026-12-21'), 'Ends tomorrow');
  assert.equal(endsLabel('2026-12-24', '2026-12-21'), '3 days left');
  assert.equal(endsLabel('2027-01-30', '2026-12-21'), null);
  assert.equal(endsLabel('2026-12-20', '2026-12-21'), null);
  assert.equal(headline({ percent_off: 80, title: '', offer_type: 'deal' }), '80% OFF');
  assert.equal(headline({ percent_off: null, title: 'Up to ₹3,000 off on realme phones', offer_type: 'deal' }), '₹3,000 OFF');
  assert.equal(headline({ percent_off: null, title: 'Buy 2 get 2 free', offer_type: 'coupon' }), 'COUPON');
});
