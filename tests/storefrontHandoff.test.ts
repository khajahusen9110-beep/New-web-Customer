import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the storefront files import each other without ".ts", as Vite allows
registerHooks({ resolve: (s, c, next) => next(/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c) });
const { handoffUrl, linesFromMenu, needsHomeAddress, readHandoff } = await import('../src/storefront/handoff.ts');

const P = '00000000-0000-4000-8000-000000000001', V = '00000000-0000-4000-8000-000000000002', Q = '00000000-0000-4000-8000-000000000003';
const item = (id: string, o = {}) => ({ id, name: `Item ${id.slice(-1)}`, description: null, image_url: null, is_veg: null, food_type: null, price: 100, variants: [], ...o });
const line = (productId: string, o = {}) => ({ key: productId, productId, variantId: null, name: 'old name', label: '', price: 1, quantity: 2, ...o });
const hashOf = (url: string) => url.slice(url.indexOf('#'));

test('own domain: only sign-in pages move to the Sndmart address', () => {
  assert.deepEqual(['/', '/checkout', '/orders', '/order/abc', '/account', '/poster', '/ordering-tips'].map(needsHomeAddress), [false, true, true, true, true, false, false]);
});
test('own domain: the cart arrives with names and prices from the menu', () => {
  const url = handoffUrl('https://biryani-house.sndmart.in', '/checkout', [line(P, { note: ' Happy & "sweet" #1 ' }), line(Q, { variantId: V })], 'SAVE10');
  assert.ok(url.startsWith('https://biryani-house.sndmart.in/checkout#cart='));
  assert.ok(!url.includes('old name'));
  const h = readHandoff(hashOf(url))!;
  assert.equal(h.c, 'SAVE10');
  const lines = linesFromMenu([{ category_id: null, category: 'x', items: [item(P, { max_qty: 1 }), item(Q, { variants: [{ id: V, label: 'Full', price: 220 }] })] }], h);
  assert.deepEqual(lines.map((l) => [l.name, l.label, l.price, l.quantity, l.note]), [['Item 1', '', 100, 1, 'Happy & "sweet" #1'], ['Item 3', 'Full', 220, 2, undefined]]);
});
test('own domain: an empty cart needs no extra part in the link', () => {
  assert.equal(handoffUrl('https://a.sndmart.in/', '/orders', [], 'X'), 'https://a.sndmart.in/orders');
});
test('own domain: made-up links are dropped', () => {
  const bad = (d: unknown) => readHandoff('#cart=' + encodeURIComponent(JSON.stringify(d)));
  for (const h of ['', '#cart=%', '#cart={', '#other=1']) assert.equal(readHandoff(h), null);
  assert.deepEqual(bad({ l: [['x', null, 1], [P, 5, 1], [P, null, 0], [P, null, 51], [P, null, 1.5], 'a', null] })!.l, []);
  assert.deepEqual(bad(null)?.l ?? [], []);
  assert.deepEqual(linesFromMenu([{ category_id: null, category: 'x', items: [item(P, { sold_out: true })] }], bad({ l: [[P, null, 1], [Q, null, 1]] })!), []);
});
