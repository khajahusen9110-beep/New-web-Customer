import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatHistory, cleanQuestion, showsHelper, starterQuestions } from '../src/storefront/aiChat.ts';

test('only the last 4 answered turns go with a question', () => {
  const turns = Array.from({ length: 6 }, (_, i) => ({ q: `q${i}`, a: `a${i}` }));
  assert.deepEqual(chatHistory(turns).map((t) => t.q), ['q2', 'q3', 'q4', 'q5']);
  assert.equal(chatHistory([{ q: 'x', a: ' ' }]).length, 0);
  assert.equal(chatHistory([{ q: 'x'.repeat(400), a: 'y' }])[0].q.length, 300);
});

test('a question needs 2 letters and is cut at 300', () => {
  assert.equal(cleanQuestion(' a '), null);
  assert.equal(cleanQuestion('  rate   kya hai '), 'rate kya hai');
  assert.equal(cleanQuestion('z'.repeat(500))?.length, 300);
});

test('no helper at checkout, on the poster or a bill', () => {
  assert.equal(showsHelper('/'), true);
  assert.equal(showsHelper('/item/1'), true);
  assert.equal(showsHelper('/checkout'), false);
  assert.equal(showsHelper('/poster'), false);
  assert.equal(showsHelper('/bill/9'), false);
});

test('starter questions fit a shop or a restaurant', () => {
  assert.equal(starterQuestions('shop').length, 3);
  assert.notDeepEqual(starterQuestions('shop'), starterQuestions('hotel'));
});
