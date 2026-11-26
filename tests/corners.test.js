import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnsOf, cornersQuery, cornerName, parseCorners, pickCorners } from '../js/corners.js';
import { phrase } from '../js/instructions.js';
import { prepareTrip } from '../js/routing.js';
import { cityTrip } from './helpers/fixtures.js';

test('the turns on a route, and what to ask at each', () => {
  const route = prepareTrip(cityTrip());
  const turns = turnsOf(route);
  assert.deepEqual(turns.map((x) => x.index), [1, 2]);
  assert.equal(turns[0].left, false);
  assert.equal(turns[1].left, true);
  assert.match(cornersQuery(turns), /around:45,3\.15000,101\.71000/);
});

test('what a corner is called: the brand of a petrol station, a mosque\'s name; not too long', () => {
  assert.deepEqual(cornerName({ amenity: 'fuel', brand: 'Petronas', name: 'Petronas Jalan Ampang' }), { name: 'Petronas', rank: 0 });
  assert.equal(cornerName({ amenity: 'place_of_worship', name: 'Masjid Al-Falah' }).name, 'Masjid Al-Falah');
  assert.equal(cornerName({ amenity: 'fast_food', name: 'Kedai Burger' }), null, 'no brand, no landmark');
  assert.equal(cornerName({ amenity: 'school', name: 'Sekolah Kebangsaan Taman Tun Dr Ismail Dua' }), null);
  assert.equal(cornerName({ shop: 'bakery', name: 'Roti' }), null);
});

test('on the corner you turn to first; the best kind of place; nothing far off', () => {
  const route = prepareTrip(cityTrip());
  const turns = turnsOf(route);
  const places = parseCorners({ elements: [
    { type: 'node', id: 1, lat: 3.1497, lon: 101.7101, tags: { amenity: 'place_of_worship', name: 'Masjid Al-Falah' } },   // right, turning right
    { type: 'node', id: 2, lat: 3.1503, lon: 101.7098, tags: { amenity: 'fuel', brand: 'Shell' } },                       // left, turning right
    { type: 'node', id: 3, lat: 3.1603, lon: 101.7101, tags: { amenity: 'school', name: 'SK Pinang' } },
    { type: 'way', id: 4, center: { lat: 3.17, lon: 101.72 }, tags: { amenity: 'fuel', brand: 'BHP' } },
  ] });
  const picked = pickCorners(turns, places);
  assert.equal(picked.get(1), 'Masjid Al-Falah');
  assert.equal(picked.get(2), 'SK Pinang');
});

test('said with the turn, in each language; only for turns', () => {
  const m = { type: 10, street_names: ['Jalan Tun Razak'], landmark: 'Petronas' };
  assert.equal(phrase(m, 'ms'), 'Belok kanan di Petronas ke Jalan Tun Razak');
  assert.equal(phrase(m, 'en'), 'Turn right at Petronas onto Jalan Tun Razak');
  assert.match(phrase(m, 'zh'), /^在Petronas/);
  assert.match(phrase(m, 'ta'), /^Petronas அருகில், /);
  assert.doesNotMatch(phrase({ ...m, type: 26 }, 'ms'), /Petronas/, 'a roundabout says its exit');
});
