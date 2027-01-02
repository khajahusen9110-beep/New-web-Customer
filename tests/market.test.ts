// Unit tests for the Marketplace rules (run with `npm test`). They match the Android app's rules and words.
import {
  offerTag, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  attrLabel,
  attrValue,
  dHash,
  distanceKm,
  distanceText,
  emptyFilter,
  endsSoonText,
  filterArgsOn,
  filterCount,
  filterableFields,
  friendlyError,
  historyLine,
  isKannada,
  isListingId,
  isSaleCategory,
  joinAnd,
  listingStatusNote,
  listingStatusTag,
  marketRupees,
  memberSince,
  metaLine,
  niceAmount,
  offerTag,
  phoneDigits,
  pricePresets,
  ratingText,
  reviewTimeText,
  serverSort,
  shareText,
  shortDate,
  trustTemperature,
  videoSizeOk,
  whatsAppUrl,
  yearProblem,
} from '../src/lib/market.ts';

test('prices use Indian grouping and the period', () => {
  assert.equal(marketRupees(7000, 'month'), '₹7,000/month');
  assert.equal(marketRupees(150000), '₹1,50,000');
  assert.equal(marketRupees(450, 'day'), '₹450/day');
  assert.equal(marketRupees(99.5), '₹99.50');
});

test('distance words match the app', () => {
  assert.equal(distanceText(0.4), 'Under 1 km');
  assert.equal(distanceText(2.345), '2.3 km');
  assert.equal(distanceText(12.6), '13 km');
  const km = distanceKm(15.77, 76.76, 15.78, 76.76);
  assert.ok(km > 1.0 && km < 1.2);
  assert.equal(metaLine({ locality: 'Gandhi Nagar', distanceKm: 0.8, categoryName: 'House for rent' }), 'Gandhi Nagar  ·  Under 1 km  ·  House for rent');
  assert.equal(metaLine({ locality: ' ', distanceKm: 3, categoryName: 'PG' }, false), 'PG');
});

test('dates and member since', () => {
  assert.equal(shortDate('2026-12-16T10:00:00Z'), '16 Dec');
  assert.equal(shortDate(null), '');
  assert.equal(shortDate('bad'), '');
  assert.equal(memberSince('2026-12-01T00:00:00Z'), 'Member since Dec 2026');
});

test('detail labels and values', () => {
  assert.equal(attrLabel('bhk'), 'BHK');
  assert.equal(attrLabel('km_driven'), 'KM driven');
  assert.equal(attrLabel('area_sqft'), 'Area (sq ft)');
  assert.equal(attrValue('km_driven', '25000'), '25,000');
  assert.equal(attrValue('year', '2019'), '2019');
  assert.equal(attrValue('bhk', '2 BHK'), '2 BHK');
});

test('model year must be real', () => {
  const now = new Date('2026-12-20');
  assert.equal(yearProblem('year', '2019', now), null);
  assert.equal(yearProblem('year', '1949', now), 'Enter a year from 1950 to 2027');
  assert.equal(yearProblem('year', '2028', now), 'Enter a year from 1950 to 2027');
  assert.equal(yearProblem('km_driven', '1', now), null);
  assert.equal(yearProblem('year', '', now), null);
});

test('sale categories by whole word only', () => {
  assert.ok(isSaleCategory('Houses & Flats (Sale)'));
  assert.ok(isSaleCategory('Plots & Land'));
  assert.ok(!isSaleCategory('Counter Staff & Salesman'));
  assert.ok(!isSaleCategory('Houses for rent'));
});

test('offer suggestions are rounded like people say them', () => {
  assert.equal(niceAmount(6175), 6200);
  assert.equal(niceAmount(1234), 1250);
  assert.equal(niceAmount(457), 460);
});

test('trust temperature', () => {
  const base = trustTemperature({ badges: [], hasVideo: false, needsConfirmation: false });
  assert.equal(base.value, 36.5);
  assert.equal(base.label, 'New seller');
  assert.deepEqual(base.reasons, ['No checks yet. This seller is new on Sndmart.']);
  const good = trustTemperature({ badges: ['phone_verified', 'selfie_verified'], hasVideo: true, needsConfirmation: false });
  assert.equal(good.value, 38.2);
  assert.equal(good.label, 'Trusted');
  assert.equal(good.tone, 'success');
  const best = trustTemperature({ badges: ['phone_verified', 'selfie_verified', 'documents_checked', 'ownership_proof', 'sndmart_checked'], hasVideo: true, needsConfirmation: false });
  assert.equal(best.label, 'Very trusted');
  const stale = trustTemperature({ badges: [], hasVideo: false, needsConfirmation: true });
  assert.equal(stale.label, 'Ask first');
  assert.ok(stale.reasons[0].startsWith('!'));
});

test('statuses and their notes', () => {
  assert.deepEqual(listingStatusTag('pending_review'), ['Being checked by Sndmart', 'warn']);
  assert.equal(listingStatusNote({ status: 'live', needsConfirmation: false, reviewReason: null }), null);
  assert.match(listingStatusNote({ status: 'hidden', needsConfirmation: false, reviewReason: 'no_confirmation' })!, /did not confirm/);
  assert.equal(listingStatusNote({ status: 'rejected', needsConfirmation: false, reviewReason: 'Blurry photos.' }), 'Not approved: Blurry photos. Fix it and post again.');
  assert.deepEqual(offerTag({ status: 'pending', isMine: false }), ['Waiting for you', 'warn']);
  assert.deepEqual(offerTag({ status: 'pending', isMine: true }), ['Waiting for reply', 'neutral']);
});

test('ends soon only for live posts in the last 3 days', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.equal(endsSoonText('2026-12-20T10:00:00Z', 'live', now), 'Ends today. Renew it to keep it.');
  assert.equal(endsSoonText('2026-12-21T10:00:00Z', 'live', now), 'Ends tomorrow. Renew it to keep it.');
  assert.equal(endsSoonText('2026-12-22T10:00:00Z', 'live', now), 'Ends in 2 days. Renew it to keep it.');
  assert.equal(endsSoonText('2026-12-30T10:00:00Z', 'live', now), null);
  assert.equal(endsSoonText('2026-12-20T10:00:00Z', 'sold', now), null);
});

test('filters: count, server sort and when new arguments are sent', () => {
  const f = emptyFilter();
  assert.equal(filterCount(f), 0);
  assert.equal(serverSort(f, true), 'nearest');
  assert.equal(serverSort(f, false), 'newest');
  assert.equal(filterArgsOn(f), false);
  const g = { ...f, maxPrice: 6000, attrs: { bhk: ['2 BHK'], furnishing: [] }, radiusKm: 5 };
  assert.equal(filterCount(g), 3);
  assert.equal(filterArgsOn(g), true);
  assert.equal(filterArgsOn({ ...f, radiusKm: 3, sort: 'newest' }), false);
  assert.equal(pricePresets('property', true)[3][1], 4_000_000);
  const fields = filterableFields([
    { key: 'bhk', label: 'BHK', type: 'select', options: ['1 BHK', '2 BHK'], required: true, placeholder: null },
    { key: 'note', label: 'Note', type: 'text', options: [], required: false, placeholder: null },
    { key: 'parking', label: 'Parking', type: 'yesno', options: [], required: false, placeholder: null },
  ]);
  assert.deepEqual(fields.map((x) => x.key), ['bhk', 'parking']);
});

test('server error codes become plain words, whole codes only', () => {
  assert.equal(friendlyError('SELLER_BLOCKED', 'x'), 'Your seller account is blocked. Contact support.');
  assert.equal(friendlyError('error: BLOCKED', 'x'), 'You cannot contact this seller.');
  assert.equal(friendlyError('DEVICE_BLOCKED', 'x'), 'This device cannot post. Contact support.');
  assert.equal(friendlyError('duplicate key value violates unique constraint', 'x'), 'You already did this.');
  assert.equal(friendlyError('TypeError: Failed to fetch', 'x'), 'No internet. Try again.');
  assert.equal(friendlyError('new row violates row-level security policy', 'Could not save'), 'Could not save');
  assert.equal(friendlyError(null, 'Could not load'), 'Could not load');
});

test('small helpers', () => {
  assert.equal(phoneDigits('+91 98765 43210'), '9876543210');
  assert.equal(joinAnd(['a']), 'a');
  assert.equal(joinAnd(['a', 'b', 'c']), 'a, b and c');
  assert.equal(reviewTimeText(24), '1 day');
  assert.equal(reviewTimeText(48), '2 days');
  assert.equal(reviewTimeText(6), '6 hours');
  assert.equal(ratingText(4.25, 8), '★ 4.3 (8)');
  assert.equal(ratingText(null, 0), null);
  assert.ok(isKannada('ಮನೆ ಬಾಡಿಗೆಗೆ'));
  assert.ok(!isKannada('House for rent'));
  assert.ok(isListingId('3f2b8c1e-1d2a-4b5c-9e8f-0a1b2c3d4e5f'));
  assert.ok(!isListingId('offers'));
  assert.equal(whatsAppUrl('9876543210', 'Hi'), 'https://wa.me/919876543210?text=Hi');
  assert.match(shareText('2 BHK', 7000, 'month', 'abc'), /₹7,000\/month\nSee it on Sndmart: https:\/\/sndmart\.in\/market\/abc$/);
  assert.equal(historyLine('2026-12-10: Posted at ₹7000').body, 'Posted at ₹7,000');
  assert.equal(historyLine('2026-12-10: Posted at ₹7000').date, '10 Dec');
  assert.ok(videoSizeOk(4_000_000));
  assert.ok(!videoSizeOk(6_000_000));
});

test('photo fingerprint matches the app (dHash, signed 64-bit)', () => {
  // brighter on the left of every pair -> all bits 1 -> -1 as a signed Long
  const falling = Array.from({ length: 72 }, (_, i) => 255 - (i % 9) * 10);
  assert.equal(dHash(falling), '-1');
  const rising = Array.from({ length: 72 }, (_, i) => (i % 9) * 10);
  assert.equal(dHash(rising), '0');
});

test('a number request is not shown as an offer', () => {
  assert.deepEqual(offerTag({ status: 'accepted', isMine: true, isContact: true, sellerSide: false }), ['Number', 'success']);
  assert.deepEqual(offerTag({ status: 'accepted', isMine: false, isContact: true, sellerSide: true }), ['New buyer', 'success']);
  assert.deepEqual(offerTag({ status: 'accepted', isMine: true }), ['Accepted', 'success']);
});
