// Unit tests for the Jobs text rules (run with `npm test`; Node 22's built-in test runner).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOfficialLink, parseVoiceJob, shortJobName } from '../src/lib/jobsText.ts';

const LOCAL = [
  { id: 'c', name: 'Construction & Mason Helper' },
  { id: 'f', name: 'Farm Work (Cutting, Sowing, Spraying)' },
  { id: 'l', name: 'Loading & Unloading' },
  { id: 'h', name: 'House Help, Cleaning & Cooking' },
  { id: 'o', name: 'Other Daily Work' },
];

test('government links must be https on a government site', () => {
  assert.equal(isOfficialLink('https://karnataka.gov.in/notice.pdf'), true);
  assert.equal(isOfficialLink('https://kpsc.kar.nic.in'), true);
  assert.equal(isOfficialLink('https://www.ibps.in/crp'), true);
  assert.equal(isOfficialLink('http://karnataka.gov.in'), false);
  assert.equal(isOfficialLink('https://karnataka-gov.in.example.com/x'), false);
  assert.equal(isOfficialLink('https://evilgov.in'), false);
  assert.equal(isOfficialLink('https://gov.in.fake.com'), false);
});

test('short job names for chips', () => {
  assert.equal(shortJobName('Construction & Mason Helper'), 'Construction');
  assert.equal(shortJobName('Billing, Tally & Accountant'), 'Billing');
  assert.equal(shortJobName('Farm Work (Cutting, Sowing, Spraying)'), 'Farm Work');
});

test('voice post in Kannada (Latin letters)', () => {
  const d = parseVoiceJob('Naale ibbaru kooli beku gaare kelasa, dina 700 rupayi, Ward 12', LOCAL);
  assert.equal(d.categoryId, 'c');
  assert.equal(d.price, '700');
  assert.equal(d.period, 'day');
  assert.equal(d.values.start_when, 'Tomorrow');
  // "Ward 12" is a place, not 12 people: "ibbaru" (two) wins
  assert.equal(d.values.people_needed, '2');
  assert.match(d.title, /^Construction/);
});

test('voice post: farm work with digits', () => {
  const d = parseVoiceJob('6 people for paddy cutting from monday, 650 per day', LOCAL);
  assert.equal(d.categoryId, 'f');
  assert.equal(d.values.people_needed, '6');
  assert.equal(d.price, '650');
  assert.equal(d.title, 'Farm Work, 6 people');
});

test('voice post: a ward number alone is not people', () => {
  const d = parseVoiceJob('loading work at ward 9, 500 rupees', LOCAL);
  assert.equal(d.values.people_needed, undefined);
  assert.equal(d.categoryId, 'l');
});

test('voice post: nothing understood falls back to other daily work', () => {
  const d = parseVoiceJob('kelasa ide', LOCAL);
  assert.equal(d.categoryId, 'o');
  assert.equal(d.price, null);
  assert.equal(d.title, 'Daily work');
});
