import { test } from 'node:test';
import assert from 'node:assert/strict';
import { understandAsk, understand } from '../js/voice-search.js';

test('what, where and how, as you\'d say it', () => {
  assert.deepEqual(understandAsk('nasi lemak dekat KLCC yang buka sekarang'), { kind: 'ask', category: 'food', term: 'nasi lemak', where: 'place', place: 'KLCC', open: true, halal: undefined, here: undefined });
  assert.equal(understandAsk('petrol on the way').where, 'route');
  assert.equal(understandAsk('halal food near me').halal, true);
  assert.equal(understandAsk('makan dekat Mid Valley').place, 'Mid Valley');
  assert.equal(understandAsk('pasar malam malam ni').category, 'market');
  assert.equal(understandAsk('weekend ideas').category, 'ideas');
  assert.equal(understandAsk('kedai kopi').term, 'kopi');
  assert.equal(understandAsk('burger open now').open, true);
});

test('a name with a kind word in it is a name', () => {
  for (const q of ['Pasar Seni', 'Restoran Rebung', 'Nasi Lemak Wanjo', 'KLCC', 'Sunway Pyramid', 'Hotel Majestic Kuala Lumpur', 'Petronas Twin Towers']) {
    assert.equal(understandAsk(q), null, q);
  }
});

test('said aloud: an ask, unless it\'s the plain nearest', () => {
  assert.equal(understand('bawa saya ke nasi lemak dekat KLCC').kind, 'ask');
  assert.deepEqual(understand('stesen minyak terdekat'), { kind: 'nearby', category: 'fuel' });
  assert.equal(understand('Pasar Seni').kind, 'search');
});
