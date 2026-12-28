import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visitSourceFrom } from '../src/storefront/visits.ts';

const from = (search: string, referrer = '') => visitSourceFrom(search, referrer, 'biryani-house.sndmart.in');

test('website visitor source: reads the poster, link tags and ad ids first', () => {
  assert.equal(from('?s=qr'), 'qr');
  assert.equal(from('?utm_source=IG'), 'instagram');
  assert.equal(from('?utm_source=whatsapp', 'https://www.google.com/'), 'whatsapp');
  assert.equal(from('?fbclid=x'), 'facebook');
  assert.equal(from('?gclid=x'), 'google');
  assert.equal(from('?s=pamphlet'), 'other');
});
test('website visitor source: then the page before', () => {
  assert.equal(from('', 'https://l.instagram.com/?u=x'), 'instagram');
  assert.equal(from('', 'https://lm.facebook.com/'), 'facebook');
  assert.equal(from('', 'https://www.google.co.in/'), 'google');
  assert.equal(from('', 'https://example.com/'), 'other');
  assert.equal(from('', 'android-app://com.whatsapp/'), 'whatsapp');
});
test('website visitor source: its own pages and unknown are direct', () => {
  assert.equal(from(''), 'direct');
  assert.equal(from('', 'https://biryani-house.sndmart.in/orders'), 'direct');
  assert.equal(from('', 'not a url'), 'direct');
});
