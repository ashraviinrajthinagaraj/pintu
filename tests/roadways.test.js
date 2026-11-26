import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadwaysQuery, widthOf, isNarrow, isUnlit, parseRoadways, stretchesOn, summarise, inTheDark, mosquesOn, mosquesAtPrayers, mayMeetJumaat, isFriday, jumaatWindow } from '../js/roadways.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip, P } from './helpers/fixtures.js';

const kampung = () => prepareTrip(buildTrip(P.a, [
  { to: [101.727, 3.15], type: 1, street: 'Jalan Kampung', kph: 50 },
  { to: [101.727, 3.162], type: 10, street: 'Jalan Masjid', kph: 30 },
]));
const way = (id, tags, pts) => ({ type: 'way', id, tags, geometry: pts.map(([lon, lat]) => ({ lat, lon })) });

test('asked for along the route: unlit, narrow and (near Friday prayers) mosques', () => {
  const q = roadwaysQuery([[101.7, 3.15], [101.71, 3.15]]);
  assert.match(q, /"lit"="no"/);
  assert.match(q, /\["width"\]/);
  assert.match(q, /\.w out tags geom/);
  assert.doesNotMatch(q, /place_of_worship/);
  assert.match(roadwaysQuery([[101.7, 3.15]], { mosques: true }), /place_of_worship.*out tags center/);
});

test('narrow: too narrow for two cars to pass', () => {
  assert.equal(widthOf('3.5'), 3.5);
  assert.equal(widthOf('3,5 m'), 3.5);
  assert.equal(widthOf('12 ft'), null);
  assert.equal(isNarrow({ highway: 'residential', width: '3' }), true);
  assert.equal(isNarrow({ highway: 'residential', width: '6' }), false);
  assert.equal(isNarrow({ highway: 'residential', width: '3.5', oneway: 'yes' }), false, 'one way, room enough');
  assert.equal(isNarrow({ highway: 'unclassified', lanes: '1' }), true);
  assert.equal(isNarrow({ highway: 'primary', lanes: '1' }), false);
  assert.equal(isNarrow({ highway: 'track' }), true);
  assert.equal(isNarrow({ highway: 'service', service: 'parking_aisle', narrow: 'yes' }), false, 'a car park');
  assert.equal(isUnlit({ lit: 'no' }), true);
  assert.equal(isUnlit({ lit: 'yes' }), false);
});

test('the stretches of route along such roads, going along them, not across', () => {
  const route = kampung();
  const { roads, mosques } = parseRoadways({ elements: [
    way(1, { highway: 'unclassified', lit: 'no', name: 'Jalan Kampung' }, [[101.705, 3.15], [101.72, 3.15]]),
    way(2, { highway: 'residential', width: '3', name: 'Jalan Masjid' }, [[101.727, 3.15], [101.727, 3.162]]),
    way(3, { highway: 'residential', lit: 'no', name: 'Lorong Seberang' }, [[101.71, 3.149], [101.71, 3.151]]),
    { type: 'node', id: 9, lat: 3.1556, lon: 101.7273, tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Masjid Kampung' } },
  ] });
  assert.equal(roads.length, 3);
  assert.equal(mosques.length, 1);
  const unlit = stretchesOn(route, roads, isUnlit);
  assert.equal(unlit.length, 1, 'the lane across is not along the route');
  assert.ok(Math.abs(unlit[0].from - 555) < 40, String(unlit[0].from));
  assert.ok(Math.abs(unlit[0].to - 2220) < 40, String(unlit[0].to));
  const narrow = stretchesOn(route, roads, isNarrow);
  assert.equal(narrow.length, 1);
  assert.ok(narrow[0].from > 2950 && narrow[0].to > 4200, JSON.stringify(narrow));
  assert.equal(summarise(route, narrow).road, 'Jalan Masjid');
  assert.equal(stretchesOn(route, [], isUnlit).length, 0);
});

test('unlit only matters in the dark, when you\'d be there', () => {
  const route = kampung();
  const list = [{ from: 500, to: 2200, name: 'Jalan Kampung' }];
  assert.equal(inTheDark(route, list, Date.parse('2026-11-26T21:00:00+08:00')).length, 1);
  assert.equal(inTheDark(route, list, Date.parse('2026-11-26T10:00:00+08:00')).length, 0);
  assert.equal(inTheDark(route, list, Date.parse('2026-11-26T19:05:00+08:00')).length, 0, 'just after sunset, still light');
});

test('Friday prayers: mosques beside the road (not the surau), when it\'s busy there', () => {
  const route = kampung();
  const list = mosquesOn(route, [
    { id: 'n/1', lng: 101.7273, lat: 3.1556, name: 'Masjid Kampung' },
    { id: 'n/2', lng: 101.712, lat: 3.1503, name: 'Surau Al-Ikhlas' },
    { id: 'n/3', lng: 101.712, lat: 3.16, name: 'Masjid Jauh' },
  ]);
  assert.deepEqual(list.map((m) => m.name), ['Masjid Kampung']);
  const zohor = (ms) => Date.parse(`${new Date(ms + 8 * 3600e3).toISOString().slice(0, 10)}T13:05:00+08:00`);
  const fri = Date.parse('2026-11-27T12:50:00+08:00');
  assert.equal(isFriday(fri), true);
  assert.equal(mosquesAtPrayers(route, list, fri, zohor).length, 1);
  assert.equal(mosquesAtPrayers(route, list, Date.parse('2026-11-27T15:00:00+08:00'), zohor).length, 0, 'after');
  assert.equal(mosquesAtPrayers(route, list, Date.parse('2026-11-26T12:50:00+08:00'), zohor).length, 0, 'a Thursday');
  assert.equal(mayMeetJumaat(fri, fri + 600e3, zohor), true);
  assert.equal(mayMeetJumaat(fri - 4 * 3600e3, fri - 3 * 3600e3, zohor), false);
  const w = jumaatWindow(zohor(fri));
  assert.equal(new Date(w.to + 8 * 3600e3).toISOString().slice(11, 16), '14:20');
});
