import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateLine, readVisit, tableBill, tableCodeFrom, tableLink, tablesFromHash, VISIT_MS } from '../src/storefront/tableInfo.ts';

const CODE = '0a1b2c3d4e5f', SF = 'site-1', NOW = Date.parse('2026-12-28T12:00:00Z');

test('table: the QR link and the code in it', () => {
  const link = tableLink('https://biryani-house.sndmart.in/', CODE);
  assert.equal(link, `https://biryani-house.sndmart.in/?table=${CODE}&s=qr`);
  assert.equal(tableCodeFrom(new URL(link).search), CODE);
  assert.equal(tableCodeFrom('?s=qr'), null);
  assert.equal(tableCodeFrom('?table=<script>'), 'bad');
  assert.equal(tableCodeFrom('?table= 0A1B2C3D4E5F '), CODE);
});
test('table: a visit ends after a few hours and belongs to one website', () => {
  const v = JSON.stringify({ storefrontId: SF, code: CODE, at: NOW });
  assert.equal(readVisit(v, SF, NOW + VISIT_MS - 1)?.code, CODE);
  assert.equal(readVisit(v, SF, NOW + VISIT_MS), null);
  assert.equal(readVisit(v, 'site-2', NOW), null);
  assert.equal(readVisit(v, SF, NOW - 1), null);
  assert.equal(readVisit('{"storefrontId":"site-1","code":"x","at":0}', SF, 1), null);
  assert.equal(readVisit('not json', SF, NOW), null);
  assert.equal(readVisit(null, SF, NOW), null);
});
test('table: the running bill', () => {
  const o = (x: object) => ({ table_name: 'Table 5', status: 'preparing', payment_method: 'cash', payment_status: 'pending', total_amount: 99.99, created_at: '2026-12-28T11:00:00Z', ...x }) as never;
  const list = [o({}), o({ total_amount: '110.10' }), o({ payment_method: 'upi', payment_status: 'paid', total_amount: 200 }), o({ payment_method: 'upi', total_amount: 500 }),
    o({ status: 'cancelled' }), o({ status: 'delivered' }), o({ table_name: 'Table 6' }), o({ table_name: null }), o({ created_at: '2026-12-27T11:00:00Z' })];
  assert.deepEqual(tableBill(list, 'Table 5', NOW), { count: 3, due: 210.09, paid: 200 });
  assert.deepEqual(tableBill([], 'Table 5', NOW), { count: 0, due: 0, paid: 0 });
});
test('table: the tables to print come from the link', () => {
  const hash = (x: unknown) => '#tables=' + encodeURIComponent(JSON.stringify(x));
  assert.deepEqual(tablesFromHash(hash([['Table 1', CODE], ['  Family room & bar ', CODE], ['x', 'bad'], ['', CODE], 5])), [{ name: 'Table 1', code: CODE }, { name: 'Family room & bar', code: CODE }]);
  assert.deepEqual(tablesFromHash('#tables=%'), []);
  assert.deepEqual(tablesFromHash('#cart=[]'), []);
  assert.equal(tablesFromHash(hash(Array.from({ length: 150 }, () => ['T', CODE]))).length, 100);
});
test('table: what happens with an order that is paid later', () => {
  const t = (x: object) => ({ name: 'Table 1', on: true, problem: null, upi: true, counter: true, calls: [], ...x }) as never;
  assert.equal(gateLine(t({})), null, 'a server that checks nobody');
  assert.equal(gateLine(t({ gate: 'go' }))?.good, true);
  assert.match(gateLine(t({ gate: 'staff', why: 'first', locate: true }))!.text, /^You are in the hotel/);
  assert.match(gateLine(t({ gate: 'staff', why: 'first', locate: false }))!.text, /^The staff look/);
  assert.match(gateLine(t({ gate: 'staff', why: 'unknown', locate: true }))!.text, /^The staff look/);
  assert.deepEqual(gateLine(t({ gate: 'refuse', gate_text: 'Your phone is about 6 km away from here.' })), { text: 'Your phone is about 6 km away from here.', good: false });
});
