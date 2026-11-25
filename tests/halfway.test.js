import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupe, fairest, middles } from '../js/halfway.js';
import { fetchDriveTimes, prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

test('the middle of the way by drive time, not distance: slow town roads count for more', () => {
  // 10 km slowly through town, then 40 km of highway: the same time each.
  const route = prepareTrip(buildTrip([101.0, 3.0], [
    { to: [101.0, 3.09], kph: 25 },
    { to: [101.0, 3.45], kph: 100 },
  ]));
  const [mid, before, after] = middles(route);
  // Half the time is gone where the town ends, about 10 km in: not halfway's 25 km.
  assert.ok(Math.abs(mid.s - 10000) < 600, mid.s);
  assert.ok(Math.abs(mid.lat - 3.09) < 0.006, mid.lat);
  assert.equal(mid.lng, 101.0);
  assert.ok(before.s < mid.s && mid.s < after.s);
});

test('the fairest place first: whoever drives longer drives least, then the least in all', () => {
  const places = [{ name: 'Lopsided' }, { name: 'Even' }, { name: 'No way' }, { name: 'Even, further' }, { name: 'Close for one' }];
  const times = [{ a: 600, b: 2400 }, { a: 1500, b: 1500 }, { a: 900, b: null }, { a: 1700, b: 1700 }, { a: 1200, b: 1600 }];
  assert.deepEqual(fairest(places, times).map((p) => [p.name, p.a, p.b]), [
    ['Even', 1500, 1500], ['Close for one', 1200, 1600], ['Even, further', 1700, 1700], ['Lopsided', 600, 2400],
  ]);
  assert.equal(fairest(places, times, 2).length, 2);
});

test('a place found twice (the tiles and OpenStreetMap, two middles) is kept once', () => {
  const a = { id: 'node/1', name: 'Mamak A', lng: 101.0, lat: 3.0 };
  const out = dedupe([a, { id: 'node/1', name: 'Mamak A', lng: 101.0, lat: 3.0 }, { name: 'Mamak A', lng: 101.0003, lat: 3.0 }, { name: 'Mamak A', lng: 101.01, lat: 3.0 }, { name: 'Kopitiam', lng: 101.0, lat: 3.0 }]);
  assert.deepEqual(out.map((p) => [p.name, p.lng]), [['Mamak A', 101.0], ['Mamak A', 101.01], ['Kopitiam', 101.0]]);
});

test('drive times from a few places to others: sources and targets apart', async () => {
  let asked;
  const fetchImpl = async (url) => {
    asked = JSON.parse(new URL(url).searchParams.get('json'));
    return new Response(JSON.stringify({ sources_to_targets: [
      [{ to_index: 0, time: 100 }, { to_index: 1, time: 200 }, { to_index: 2, time: null }],
      [{ to_index: 0, time: 300 }, { to_index: 1, time: 400 }, { to_index: 2, time: 500 }],
    ] }), { status: 200 });
  };
  const providers = [{ name: 'fossgis', matrixUrl: 'https://valhalla1.openstreetmap.de/sources_to_targets', method: 'GET' }];
  const rows = await fetchDriveTimes([{ lng: 1, lat: 2 }, { lng: 3, lat: 4 }], { targets: [{ lng: 5, lat: 6 }, { lng: 7, lat: 8 }, { lng: 9, lat: 10 }], fetchImpl, providers });
  assert.deepEqual(rows, [[100, 200, null], [300, 400, 500]]);
  assert.deepEqual(asked.sources, [{ lat: 2, lon: 1 }, { lat: 4, lon: 3 }]);
  assert.deepEqual(asked.targets, [{ lat: 6, lon: 5 }, { lat: 8, lon: 7 }, { lat: 10, lon: 9 }]);
});
