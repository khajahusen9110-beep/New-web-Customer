import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (s, c, next) => next(/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? `${s}.ts` : s, c),
  // Vite gives import.meta.env; here it is empty
  load: (u, c, next) => {
    const r = next(u, c);
    return u.endsWith('/detect.ts') ? { ...r, source: String(r.source).replaceAll('import.meta.env', '({} as Record<string, unknown>)') } : r;
  },
});
const { phoneFromHash, shopPayUrl, shopReturnUrl } = await import('../src/storefront/payHome.ts');

const ID = '0a000000-0000-4000-8000-000000000001';
const p = { orderId: ID, orderNumber: 'SND-1042', razorpayOrderId: 'order_Abc123456789', keyId: 'rzp_live_Abc12345678', phone: '+91 98450 12345' };
const ret = (q: string) => shopReturnUrl(new URLSearchParams(q));

test('shop website: the payment opens on sndmart.in and comes back to the same order', () => {
  const u = new URL(shopPayUrl('Biryani-House.sndmart.in', p)!);
  assert.equal(u.origin + u.pathname, 'https://sndmart.in/pay');
  assert.deepEqual([...u.searchParams], [['o', p.razorpayOrderId], ['k', p.keyId], ['n', p.orderNumber], ['s', 'biryani-house'], ['i', ID]]);
  assert.equal(shopReturnUrl(u.searchParams), `https://biryani-house.sndmart.in/order/${ID}?paid=1`);
});
test('shop website: the phone number stays after "#"', () => {
  const u = new URL(shopPayUrl('biryani-house.sndmart.in', p)!);
  assert.ok(!u.search.includes('98450'));
  assert.equal(phoneFromHash(u.hash), '+919845012345');
  assert.equal(new URL(shopPayUrl('biryani-house.sndmart.in', { ...p, phone: null })!).hash, '');
  assert.deepEqual(['', '#c=abc', '#c=12', '#x=9845012345'].map(phoneFromHash), [null, null, null, null]);
});
test('Sndmart itself, its own names and other hosts open Razorpay in the page as before', () => {
  for (const h of ['sndmart.in', 'www.sndmart.in', 'stores.sndmart.in', 'agent.sndmart.in', 'a.b.sndmart.in', 'localhost', '127.0.0.1', 'x.workers.dev', 'www.biryanihouse.in', 'evil-sndmart.in'])
    assert.equal(shopPayUrl(h, p), null, h);
});
test('the way back only ever goes to an order page of a shop', () => {
  for (const q of ['', `i=${ID}`, 's=biryani-house', 's=biryani-house&i=12', `s=evil.com/x&i=${ID}`, `s=evil.com%23&i=${ID}`, `s=a.b&i=${ID}`, `s=stores&i=${ID}`, `s=cityadmin&i=${ID}`, `s=biryani-house&i=${ID}/../../x`, `s=-ab&i=${ID}`, `s=BIRYANI&i=${ID}`])
    assert.equal(ret(q), null, q);
});
