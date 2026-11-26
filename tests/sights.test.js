import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sightsQuery, parseSights, pickSights, wikiOf, summaryUrl, articleUrl, shortSummary, detourOf, routeLine } from '../js/sights.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// North for about 150 km.
const north = () => parseResponse({ trip: buildTrip([101.60, 3.20], [{ to: [101.60, 4.55], type: 1, street: 'PLUS', kph: 100 }]) })[0];
const el = (id, lat, lng, tags) => ({ type: 'node', id, lat, lon: lng, tags });

test('asked of OpenStreetMap around the whole route: waterfalls, viewpoints, caves and hot springs by name, other sights only with a Wikipedia entry', () => {
  const route = north();
  const q = sightsQuery(route);
  assert.match(q, /nwr\["waterway"="waterfall"\]\["name"\]\(around:4000,3\.2000,101\.6000,/);
  assert.match(q, /\["tourism"~"\^\(attraction\|museum\|zoo\|theme_park\|aquarium\|gallery\)\$"\]\["name"\]\["wikidata"\]/);
  assert.match(q, /\["natural"~"\^\(cave_entrance\|hot_spring\)\$"\]/);
  assert.ok(routeLine(route).length <= 130);
});

test('read: the kind, the Wikipedia article, once each', () => {
  const got = parseSights({ elements: [
    el(1, 3.8, 101.62, { waterway: 'waterfall', name: 'Lata Kinjang', wikipedia: 'ms:Air Terjun Lata Kinjang', wikidata: 'Q1' }),
    el(2, 3.8, 101.62, { waterway: 'waterfall', name: 'Lata Kinjang' }),
    el(3, 4.0, 101.61, { natural: 'cave_entrance', name: 'Gua Tempurung', wikidata: 'Q2' }),
    el(4, 4.2, 101.6, { tourism: 'viewpoint' }),
    { type: 'way', id: 5, center: { lat: 4.3, lon: 101.59 }, tags: { historic: 'fort', name: 'Kota Lama', wikidata: 'Q3' } },
  ] });
  assert.deepEqual(got.map((p) => [p.name, p.kind, p.known]), [['Lata Kinjang', 'waterfall', true], ['Gua Tempurung', 'cave', true], ['Kota Lama', 'historic', true]]);
  assert.deepEqual(got[0].wiki, { lang: 'ms', title: 'Air Terjun Lata Kinjang' });
  assert.equal(summaryUrl(got[0].wiki), 'https://ms.wikipedia.org/api/rest_v1/page/summary/Air_Terjun_Lata_Kinjang');
  assert.equal(articleUrl(got[0].wiki), 'https://ms.wikipedia.org/wiki/Air_Terjun_Lata_Kinjang');
  assert.equal(wikiOf('nonsense'), null);
});

test('picked: near the road, not at the ends, spread along the way, in order', () => {
  const route = north();
  const sights = parseSights({ elements: [
    el(1, 3.80, 101.62, { waterway: 'waterfall', name: 'Lata Kinjang', wikidata: 'Q1' }),
    el(2, 3.81, 101.62, { tourism: 'viewpoint', name: 'Bukit Tinjau' }),
    el(3, 4.00, 101.61, { natural: 'cave_entrance', name: 'Gua Tempurung', wikidata: 'Q2' }),
    el(4, 4.00, 101.75, { waterway: 'waterfall', name: 'Too far off' }),
    el(5, 3.21, 101.60, { waterway: 'waterfall', name: 'At the start' }),
    el(6, 4.54, 101.60, { waterway: 'waterfall', name: 'At the end' }),
  ] });
  const picked = pickSights(route, sights);
  assert.deepEqual(picked.map((p) => p.name), ['Lata Kinjang', 'Bukit Tinjau', 'Gua Tempurung']);
  assert.ok(picked[0].along < picked[2].along);
  assert.deepEqual(pickSights(route, sights, 1).map((p) => p.name), ['Gua Tempurung'], 'of the best known, the nearest the road');
});

test('what it adds is there and back; summaries cut to a sentence or two', () => {
  assert.equal(detourOf(300), 600);
  assert.equal(detourOf(null), null);
  assert.equal(shortSummary({ extract: 'Short one.' }), 'Short one.');
  const long = 'Lata Kinjang is a waterfall in Perak, Malaysia. It is visible from the North–South Expressway. ' + 'More words here. '.repeat(20);
  assert.equal(shortSummary({ extract: long }), 'Lata Kinjang is a waterfall in Perak, Malaysia. It is visible from the North–South Expressway.');
  assert.equal(shortSummary({}), '');
});
