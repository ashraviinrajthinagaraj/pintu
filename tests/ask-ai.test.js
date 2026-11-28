import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askAi, forgetAsked, fromAnswer, worthAsking } from '../js/ask-ai.js';

test('worth asking about: a sentence, not a name, a link or a place\'s coordinates', () => {
  assert.equal(worthAsking('somewhere quiet for lunch'), true);
  assert.equal(worthAsking('附近有没有清真餐厅'), true);
  assert.equal(worthAsking('Sunway Pyramid'), false);
  assert.equal(worthAsking('KLCC'), false);
  assert.equal(worthAsking('https://maps.app.goo.gl/abc def ghi'), false);
  assert.equal(worthAsking('3.1579, 101.7116'), false);
  assert.equal(worthAsking('x '.repeat(150)), false, 'not an essay');
});

test('the server\'s answer as the phone\'s own understanding would have it, with nothing it shouldn\'t say', () => {
  assert.deepEqual(fromAnswer({ ask: { category: 'food', term: 'roti canai', where: 'place', place: 'Sunway Pyramid', open: false, halal: true } }),
    { kind: 'ask', category: 'food', term: 'roti canai', where: 'place', place: 'Sunway Pyramid', open: false, halal: true, ai: true });
  assert.deepEqual(fromAnswer({ search: 'Hospital Kuala Lumpur' }), { kind: 'search', query: 'Hospital Kuala Lumpur', ai: true });
  assert.equal(fromAnswer({ none: true }), null);
  assert.equal(fromAnswer({ ask: { category: 'casino' } }), null);
  const odd = fromAnswer({ ask: { category: 'fuel', term: 'nasi', where: 'mars', place: 'X', open: 'yes' } });
  assert.deepEqual(odd, { kind: 'ask', category: 'fuel', term: '', where: 'here', place: '', open: false, halal: undefined, ai: true });
});

test('only the words and the language are sent; the same words aren\'t asked twice; no server, no asking', async () => {
  forgetAsked();
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); return new Response(JSON.stringify({ ask: { category: 'ev', term: '', where: 'here', place: '', open: false, halal: false } })); };
  const got = await askAi('where can I charge my car', 'en', { fetchImpl, server: 'https://s.test' });
  assert.equal(got.category, 'ev');
  assert.deepEqual([...new URL(asked[0]).searchParams.keys()].sort(), ['lang', 'q']);
  assert.equal(new URL(asked[0]).pathname, '/ask');
  await askAi('Where can I charge my car ', 'en', { fetchImpl, server: 'https://s.test' });
  assert.equal(asked.length, 1);
  assert.equal(await askAi('somewhere to eat please', 'ms', { fetchImpl, server: null }), null);
  assert.equal(await askAi('server is down today', 'ms', { fetchImpl: async () => new Response('', { status: 502 }), server: 'https://s.test' }), null);
  assert.equal(await askAi('no signal at all here', 'ms', { fetchImpl: async () => { throw new TypeError('offline'); }, server: 'https://s.test' }), null);
});
