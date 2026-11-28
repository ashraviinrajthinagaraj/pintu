import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sightsQuery, parseSights, pickSights, wikiOf, summaryUrl, articleUrl, shortSummary, detourOf, routeLine, inBand, detourGroups, guessDetour, detourAsk, detourTimes, DETOUR_SIDE_M, FAR_M } from '../js/sights.js';
import { routeBoxes, routeStretches } from '../js/places.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// North for about 150 km.
const north = () => parseResponse({ trip: buildTrip([101.60, 3.20], [{ to: [101.60, 4.55], type: 1, street: 'PLUS', kph: 100 }]) })[0];
// Kuala Lumpur to Perlis, about 480 km.
const longWay = () => parseResponse({ trip: buildTrip([101.69, 3.14], [{ to: [100.37, 5.50], type: 1, street: 'PLUS', kph: 100 }, { to: [100.20, 6.43], type: 1, street: 'PLUS', kph: 100 }]) })[0];
const el = (id, lat, lng, tags) => ({ type: 'node', id, lat, lon: lng, tags });

test('asked a stretch of road at a time: along the stretch anything named of these kinds, in its box only the better known', () => {
  const route = longWay();
  const boxes = routeBoxes(route, FAR_M);
  assert.ok(boxes.length >= 6 && boxes.length <= 8, String(boxes.length));
  // Each box covers its stretch and 30 km either side, and no box is huge.
  for (const [s, w, n, e] of boxes) assert.ok(n - s < 1.6 && e - w < 1.6, JSON.stringify([s, w, n, e]));
  assert.ok(boxes[0][0] < 3.14 - 0.25 && boxes.at(-1)[2] > 6.43 + 0.25);
  const [first] = routeStretches(route, FAR_M);
  assert.ok(first.line.length <= 31);
  const q = sightsQuery(first.box, first.line);
  assert.match(q, /nwr\["waterway"="waterfall"\]\["name"\]\(around:4000,3\.1400,101\.6900,/);
  assert.match(q, /\["tourism"~"\^\(attraction\|museum\|zoo\|theme_park\|aquarium\|gallery\)\$"\]\["name"\]\["wikidata"\]\(2\.\d+,101\.\d+,\d\.\d+,10\d\.\d+\);/);
  assert.match(q, /\["natural"~"\^\(beach\|cave_entrance\|hot_spring\)\$"\]\["name"\]\["wikidata"\]\(/);
  // Only the short stretch is followed as a line, never the whole way.
  assert.ok(q.split('around:')[1].split(')')[0].split(',').length <= 63);
  assert.ok(routeLine(north()).length <= 130);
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

test('picked: anything just off the road, only the better known further off, not at the ends, in order', () => {
  const route = north();
  const sights = parseSights({ elements: [
    el(1, 3.80, 101.62, { waterway: 'waterfall', name: 'Lata Kinjang', wikidata: 'Q1' }),
    el(2, 3.81, 101.62, { tourism: 'viewpoint', name: 'Bukit Tinjau' }),
    el(3, 4.00, 101.61, { natural: 'cave_entrance', name: 'Gua Tempurung', wikidata: 'Q2' }),
    el(4, 4.00, 101.75, { waterway: 'waterfall', name: 'Unknown and off the road' }),
    el(7, 4.10, 101.80, { tourism: 'museum', name: 'Muzium Jauh', wikidata: 'Q7', wikipedia: 'ms:Muzium Jauh' }),
    el(8, 4.20, 102.10, { tourism: 'museum', name: 'Too far even for a detour', wikidata: 'Q8' }),
    el(5, 3.21, 101.60, { waterway: 'waterfall', name: 'At the start' }),
    el(6, 4.54, 101.60, { waterway: 'waterfall', name: 'At the end' }),
  ] });
  const picked = pickSights(route, sights);
  assert.deepEqual(picked.map((p) => p.name), ['Lata Kinjang', 'Bukit Tinjau', 'Gua Tempurung', 'Muzium Jauh']);
  assert.ok(picked[0].along < picked[2].along);
  assert.ok(picked[3].off > 15000 && picked[3].off < 25000, String(picked[3].off));
});

test('shown by the detour you\'d take: by the road, 10 to 30 minutes, or 30 to 60, each its own; the routing server\'s times, or a guess', () => {
  const route = north();
  const timed = [
    { id: 'a', name: 'By the road', along: 40000, off: 200, score: 5, detour: 120 },
    { id: 'b', name: 'A little way', along: 70000, off: 3000, score: 4, detour: 900 },
    { id: 'c', name: 'Worth a detour', along: 90000, off: 20000, score: 6, detour: 2700 },
    { id: 'd', name: 'Not timed', along: 110000, off: 8000, score: 4, detour: null },
  ];
  assert.deepEqual(inBand(timed, 10, route.length).map((p) => p.id), ['a']);
  assert.deepEqual(inBand(timed, 30, route.length).map((p) => p.id), ['b', 'd'], 'not those by the road again');
  assert.deepEqual(inBand(timed, 60, route.length).map((p) => p.id), ['c']);
  assert.equal(guessDetour(9000), 1814, '9 km off: about half an hour there and back');
  // Timed a few at a time, close together.
  const groups = detourGroups([...timed, { id: 'e', along: 400000 }, { id: 'f', along: 115000 }, { id: 'g', along: 118000 }]);
  assert.deepEqual(groups.map((g) => g.map((p) => p.id)), [['a', 'b', 'c', 'd', 'f'], ['g'], ['e']], 'five at a time: the routing server times 100 pairs at most');
});

test('what it adds: off the road before it and back on after, less the drive between, each point facing the way you go', () => {
  const route = north();
  const group = [{ id: 'a', lng: 101.62, lat: 3.80, along: 60000 }, { id: 'b', lng: 101.70, lat: 3.81, along: 10000 }];
  const { sources, targets } = detourAsk(route, group);
  assert.equal(sources.length, 4);
  assert.deepEqual(sources.slice(2), group);
  assert.deepEqual(targets.slice(0, 2), group);
  // Before and after, DETOUR_SIDE_M either side, but not off the ends of the route.
  assert.ok(Math.abs(sources[0].lat - (route.coords[0][1] + (60000 - DETOUR_SIDE_M) / 111195)) < 0.01, String(sources[0].lat));
  assert.equal(sources[1].lat, route.coords[0][1]);
  assert.ok(Math.abs(targets[2].lat - (route.coords[0][1] + (60000 + DETOUR_SIDE_M) / 111195)) < 0.01);
  assert.ok(sources.slice(0, 2).every((p) => p.heading === 0) && targets.slice(2).every((p) => p.heading === 0), 'facing north');
  // Off the road (600 s), back on (700 s), less the 1000 s between: 300 s. One not known: null.
  const rows = [[600, 0, 1000, 0], [0, null, 0, 1000], [0, 0, 700, 0], [0, 0, 0, 500]];
  assert.deepEqual(detourTimes(rows, 2), [300, null]);
  assert.deepEqual(detourTimes(null, 2), [null, null]);
  // Never less than nothing.
  assert.deepEqual(detourTimes([[500, 0, 1000, 0], [0, 0, 0, 0], [0, 0, 400, 0], [0, 0, 0, 0]], 2).slice(0, 1), [0]);
});

test('what it adds is there and back; summaries cut to a sentence or two', () => {
  assert.equal(detourOf(300), 600);
  assert.equal(detourOf(null), null);
  assert.equal(shortSummary({ extract: 'Short one.' }), 'Short one.');
  const long = 'Lata Kinjang is a waterfall in Perak, Malaysia. It is visible from the North–South Expressway. ' + 'More words here. '.repeat(20);
  assert.equal(shortSummary({ extract: long }), 'Lata Kinjang is a waterfall in Perak, Malaysia. It is visible from the North–South Expressway.');
  assert.equal(shortSummary({}), '');
});
