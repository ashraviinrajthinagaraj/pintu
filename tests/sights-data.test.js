import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compact, kindLetter, serialise, QUERY } from '../scripts/sights-data.mjs';
import { expandSights, sightsNear, stopsOnly, tourPlaces } from '../js/sights-data.js';
import { tourStops } from '../js/tour.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

test('built each week from OpenStreetMap: Malaysia, Singapore and Brunei, the same kinds the plan offers', () => {
  assert.match(QUERY, /area\["ISO3166-1"~"\^\(MY\|SG\|BN\)\$"\]/);
  assert.match(QUERY, /nwr\["waterway"="waterfall"\]\["name"\]\(area\.a\);/);
  assert.match(QUERY, /\["tourism"~"\^\(attraction\|museum\|zoo\|theme_park\|aquarium\|gallery\)\$"\]\["name"\]\["wikidata"\]/);
  assert.equal(kindLetter({ waterway: 'waterfall' }), 'w');
  assert.equal(kindLetter({ amenity: 'place_of_worship' }), 'p');
  assert.equal(kindLetter({ amenity: 'place_of_worship', tourism: 'attraction' }), 'a');
  const data = compact({ elements: [
    { type: 'node', id: 2, lat: 4.123456, lon: 101.1, tags: { waterway: 'waterfall', name: 'Lata Kinjang', wikipedia: 'ms:Air Terjun Lata Kinjang', wikidata: 'Q1' } },
    { type: 'way', id: 1, center: { lat: 4.6, lon: 100.9 }, tags: { historic: 'fort', name: 'Kota Ngah Ibrahim', wikidata: 'Q2' } },
    { type: 'node', id: 3, lat: 4.2, lon: 101.2, tags: { tourism: 'viewpoint' } },
    { type: 'node', id: 2, lat: 4.123456, lon: 101.1, tags: { waterway: 'waterfall', name: 'Lata Kinjang' } },
    { type: 'node', id: 5, lat: 4.59, lon: 101.08, tags: { place: 'city', name: 'Ipoh', wikipedia: 'ms:Ipoh', 'wikipedia:en': 'Ipoh', 'wikipedia:zh': '怡保' } },
    // A shopping centre that calls itself an attraction: left out.
    { type: 'way', id: 6, center: { lat: 5.36, lon: 100.46 }, tags: { shop: 'mall', tourism: 'attraction', name: 'AEON MALL Bukit Mertajam', wikidata: 'Q6' } },
  ] }, '2026-11-28');
  assert.deepEqual(data.sights, [
    ['n2', 4.12346, 101.1, 'w', 'Lata Kinjang', 'ms:Air Terjun Lata Kinjang', 1],
    ['n5', 4.59, 101.08, 't', 'Ipoh', 'ms:Ipoh', 1, { en: 'Ipoh', zh: '怡保' }],
    ['w1', 4.6, 100.9, 's', 'Kota Ngah Ibrahim', '', 1],
  ]);
  const back = expandSights(JSON.parse(serialise(data)));
  assert.deepEqual(back[0], { id: 'node/2', name: 'Lata Kinjang', kind: 'waterfall', lat: 4.12346, lng: 101.1, wiki: { lang: 'ms', title: 'Air Terjun Lata Kinjang' }, known: true, wikis: { ms: 'Air Terjun Lata Kinjang' } });
  assert.deepEqual(back[1].wikis, { en: 'Ipoh', zh: '怡保', ms: 'Ipoh' });
  // Worth a stop leaves the town out; the tour guide has it, and the waterfall.
  assert.deepEqual(stopsOnly(back).map((p) => p.name), ['Lata Kinjang', 'Kota Ngah Ibrahim']);
  assert.deepEqual(tourPlaces(back).map((p) => [p.name, p.kind]), [['Lata Kinjang', 'sight'], ['Ipoh', 'town']]);
  // On a drive north through Ipoh: told about it in Chinese too.
  const route = parseResponse({ trip: buildTrip([101.08, 4.30], [{ to: [101.08, 4.90], type: 1, street: 'PLUS', kph: 100 }]) })[0];
  assert.deepEqual(tourStops(route, tourPlaces(back), 'zh').map((p) => [p.name, p.wiki.title]), [['Ipoh', '怡保']]);
  assert.throws(() => expandSights({ nope: 1 }));
});

test('those near a drive found at once, a long drive no harder than a short one', () => {
  // Kuala Lumpur to Perlis, about 480 km.
  const route = parseResponse({ trip: buildTrip([101.69, 3.14], [{ to: [100.37, 5.50], type: 1, street: 'PLUS', kph: 100 }, { to: [100.20, 6.43], type: 1, street: 'PLUS', kph: 100 }]) })[0];
  const at = (lng, lat, name) => ({ id: name, name, kind: 'attraction', lat, lng, known: true });
  const many = [];
  for (let i = 0; i < 20000; i++) many.push(at(99.6 + (i % 200) * 0.03, 1.3 + Math.floor(i / 200) * 0.06, `p${i}`));
  const started = Date.now();
  const near = sightsNear(route, [...many, at(101.0, 4.4, 'Near'), at(102.5, 4.4, 'Far east')], 35000);
  assert.ok(Date.now() - started < 1500, `${Date.now() - started} ms`);
  assert.ok(near.some((p) => p.name === 'Near'));
  assert.ok(!near.some((p) => p.name === 'Far east'));
  assert.ok(near.length < many.length / 3, String(near.length));
});
