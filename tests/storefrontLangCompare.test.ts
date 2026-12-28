import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasKannada, translateMenu } from '../src/storefront/language.ts';
import { compareRows, perHundred, toggleCompare } from '../src/storefront/compare.ts';

const item = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), description: null, image_url: null, is_veg: null, food_type: null, price: 120, variants: [], ...extra }) as never;

test('Kannada names replace English only where given', () => {
  const menu = [{ category_id: 'c1', category: 'Rice', items: [item('r', { variants: [{ id: 'v1', label: 'Half', price: 60 }] }), item('d')] }];
  const t = { products: { r: 'ಅಕ್ಕಿ' }, variants: { v1: 'ಅರ್ಧ' }, categories: { c1: 'ಅಕ್ಕಿ ಗುಂಪು' } };
  const kn = translateMenu(menu as never, t, 'kn');
  assert.equal(kn[0].category, 'ಅಕ್ಕಿ ಗುಂಪು');
  assert.equal(kn[0].items[0].name, 'ಅಕ್ಕಿ');
  assert.equal(kn[0].items[0].variants[0].label, 'ಅರ್ಧ');
  assert.equal(kn[0].items[1].name, 'D');
  assert.equal(translateMenu(menu as never, t, 'en'), menu);
  assert.equal(hasKannada(t), true);
  assert.equal(hasKannada({ products: {}, variants: {}, categories: {} }), false);
  assert.equal(hasKannada(null), false);
});

test('compare keeps at most 3', () => {
  assert.deepEqual(toggleCompare(['a', 'b', 'c'], 'd'), ['b', 'c', 'd']);
  assert.deepEqual(toggleCompare(['a', 'b'], 'a'), ['b']);
});

test('compare rows', () => {
  const r = (n: number) => `Rs ${n}`;
  const items = [item('a', { unit: '1 kg', mrp: 150, specs: [{ k: 'Brand', v: 'X' }] }), item('b', { unit: '500 g', price: 70 })];
  const rows = compareRows(items, r, (id) => (id === 'a' ? '★ 4.5 (2)' : null));
  assert.deepEqual(rows.map((x) => x.label), ['Price', 'MRP', 'Pack', 'Price per 100 g / ml', 'Rating', 'In stock', 'Brand']);
  assert.deepEqual(rows.find((x) => x.label === 'Price per 100 g / ml')!.values, ['Rs 12', 'Rs 14']);
  assert.equal(perHundred(item('c', { unit: '1 pc' }), r), '');
});

test('branch links must be plain https sites', async () => {
  const { safeBranches } = await import('../src/storefront/branchSites.ts');
  const got = safeBranches([{ name: 'A', address: null, url: 'https://a.sndmart.in' }, { name: 'B', url: 'javascript:alert(1)' }, { name: 'C', url: 'https://c.in/x?y' }, null]);
  assert.deepEqual(got.map((b) => b.name), ['A']);
  assert.deepEqual(safeBranches('x'), []);
});
