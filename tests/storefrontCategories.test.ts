import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookedLabel, bookingDays, brandList, CATEGORIES, HIGHLIGHT_ICONS, orderSteps, percentOff, sortItems, tileIcon, wordsFor } from '../src/storefront/categories.ts';
import { indiaTime, rupees } from '../src/storefront/format.ts';
import { readFileSync } from 'node:fs';

const KEYS = 'kirana dairy stationery baby_kids pets beauty home_kitchen hardware electrical plumbing sports_toys automobile agri pooja cleaning ice_cream vegetables_fruits dry_fruits meat_fish bakery_sweets gifts_flowers personalised printing electronics footwear jewellery watches bags furniture'.split(' ');
const icons = new Set(readFileSync(new URL('../src/storefront/icons.tsx', import.meta.url), 'utf8').match(/export const ICONS = \{([\s\S]*?)\};/)![1].split(/[\s,]+/).filter(Boolean));

test('categories: all 29 open store categories have their own words', () => {
  assert.deepEqual(Object.keys(CATEGORIES).sort(), [...KEYS].sort());
  assert.equal(new Set(Object.values(CATEGORIES).map((c) => c.headline)).size, 29);
  for (const [k, c] of Object.entries(CATEGORIES)) {
    assert.ok(c.headline.length <= 60 && c.line.length <= 140 && c.button.length <= 24, k);
    for (const x of [c.icon, ...c.art]) assert.ok(icons.has(x), `${k}: ${x}`);
    assert.equal(c.art.length, 4, k);
  }
});
test('categories: nothing is promised for a shop', () => {
  for (const [k, c] of Object.entries(CATEGORIES)) assert.doesNotMatch(Object.values(c).join(' '), /fresh|best|pure|organic|genuine|original|certified|hallmark|cheap|lowest|free|guarantee|\d+ ?min/i, k);
});
test('categories: an unknown one still gets a shop', () => {
  assert.equal(wordsFor('medical').button, 'Shop now');
  assert.equal(wordsFor(null).search, 'Search products');
});
test('tiles: the icon fits the name of the shop’s own category', () => {
  const t = (n: string) => tileIcon(n, 'Gem');
  assert.deepEqual(['Birthday Cakes', 'Rice & Atta', 'Cold Drinks', 'Leafy Greens', 'Mens Shoes', 'LED Bulbs', 'Dog Food', 'Visiting Cards', 'Smart Watches', 'Party Packs', 'xyz'].map(t), ['CakeSlice', 'Wheat', 'Coffee', 'Leaf', 'Footprints', 'Lightbulb', 'Dog', 'FileText', 'Watch', 'PartyPopper', 'Gem']);
  const used = [...readFileSync(new URL('../src/storefront/categories.ts', import.meta.url), 'utf8').matchAll(/\/, '([A-Za-z0-9]+)'\]/g)].map((m) => m[1]);
  assert.ok(used.length > 80);
  for (const x of [...used, ...Object.values(HIGHLIGHT_ICONS)]) assert.ok(icons.has(x), x);
});
test('how to order: says only what the shop offers', () => {
  const only = orderSteps('quick', { delivery: false, pickup: true, cash: false, upi: true, ask: false }).map((s) => s.text).join(' ');
  assert.match(only, /Pay by UPI/);
  assert.doesNotMatch(only, /cash|door|delivery/);
  assert.match(orderSteps('browse', { delivery: true, pickup: true, cash: true, upi: true, ask: false })[1].text, /visit/);
});
test('booking: full hours inside the opening time, after the notice', () => {
  const now = Date.parse('2026-12-28T05:10:00Z'); // 10:40 in India
  const d = bookingDays('09:00:00', '21:00:00', 0, now);
  assert.deepEqual([d.length, d[0].label, d[0].slots[0].label, d[0].slots.at(-1)!.label, d[1].slots[0].label], [8, 'Today', '12 PM – 1 PM', '8 PM – 9 PM', '9 AM – 10 AM']);
  assert.equal(d[0].slots[0].iso, '2026-12-28T06:30:00.000Z');
  const cake = bookingDays('09:00:00', '21:00:00', 24, now);
  assert.deepEqual([cake[0].label, cake[0].slots[0].label], ['Tomorrow', '11 AM – 12 PM']);
  assert.equal(bookingDays(null, null, 0, now)[1].slots.length, 12);
});
test('booking: half hours and shops that close after midnight', () => {
  const now = Date.parse('2026-12-27T18:35:00Z'); // 00:05 in India
  assert.deepEqual(bookingDays('09:30:00', '12:30:00', 0, now)[0].slots.map((s) => s.label), ['10 AM – 11 AM', '11 AM – 12 PM']);
  assert.deepEqual(bookingDays('18:00:00', '02:00:00', 0, now)[0].slots.map((s) => s.label), ['6 PM – 7 PM', '7 PM – 8 PM', '8 PM – 9 PM', '9 PM – 10 PM', '10 PM – 11 PM', '11 PM – 12 AM']);
  assert.equal(bookedLabel('2026-12-31T05:30:00Z'), 'Thu, 31 Dec, 11 AM – 12 PM');
});
test('sort and brands', () => {
  const i = (price: number | null, o = {}) => ({ price, variants: [], ...o });
  const list = [i(null), i(50, { mrp: 100, brand: 'B' }), i(20, { brand: 'A' }), i(5, { variants: [{ price: 90 }], mrp: 200 })];
  assert.deepEqual(sortItems(list, 'low').map((x) => x.price), [20, 50, 5, null]);
  assert.deepEqual(sortItems(list, 'high').map((x) => x.price), [5, 50, 20, null]);
  assert.deepEqual(sortItems(list, 'offer')[0].price, 50);
  assert.deepEqual([percentOff(list[1]), percentOff(list[3])], [50, 0]);
  assert.deepEqual(brandList([...list, ...list]), ['A', 'B']);
  assert.deepEqual(brandList(list), []);
});
test('money: Indian commas, paise only when there are some', () => {
  assert.deepEqual([rupees(124990), rupees(12.5), rupees(0), rupees(null), rupees(38), rupees(99.999)], ['₹1,24,990', '₹12.50', '₹0', '₹0', '₹38', '₹100']);
});
test('order time: India time', () => assert.match(indiaTime('2026-12-28T20:01:00Z'), /^29 Dec, 1:31 ?am$/i));
