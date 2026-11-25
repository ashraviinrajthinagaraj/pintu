import test from 'node:test';
import assert from 'node:assert/strict';
import { band, hazeAhead, hazeOn, loadHaze, clearHaze, readingsOf, stationsOnRoute, UNHEALTHY } from '../js/haze.js';
import { prepareTrip } from '../js/routing.js';
import { pointAt } from '../js/motion.js';
import { cityTrip } from './helpers/fixtures.js';

const NOW = Date.parse('2026-11-25T14:30:00+08:00');
const trip = prepareTrip(cityTrip());
const at = (s, off = 0) => { const [lng, lat] = pointAt(trip, s); return { lng: lng + off, lat }; };
const file = (stations, when = '2026-11-25T14:00:00+08:00') => ({
  schema: 1, kind: 'official_readings', observation_time: when, built_at: '2026-11-25T14:26:00+08:00', status: 'ok',
  source: { credit: 'Readings: Department of Environment Malaysia (DOE), Air Pollutant Index Management System (APIMS).' },
  stations: stations.map(([id, name, p, api], i) => ({ id, name, state: 'Selangor', lat: p.lat, lon: p.lng, api, time: when })),
});

test("DOE's bands", () => {
  assert.deepEqual([0, 50, 51, 100, 101, 200, 201, 300, 301].map(band), ['good', 'good', 'moderate', 'moderate', 'unhealthy', 'unhealthy', 'veryUnhealthy', 'veryUnhealthy', 'hazardous']);
  assert.equal(band(NaN), null);
});

test('only readings recent enough to go by', () => {
  const ok = readingsOf(file([['A', 'Klang', at(100), 120]]), NOW);
  assert.equal(ok.length, 1);
  assert.deepEqual([ok[0].name, ok[0].api], ['Klang', 120]);
  assert.equal(readingsOf(file([['A', 'Klang', at(100), 120]], '2026-11-25T09:00:00+08:00'), NOW), null, 'five hours old');
  assert.equal(readingsOf({ schema: 2, stations: [] }, NOW), null);
  assert.equal(readingsOf(null, NOW), null);
});

test('stations near the road, in order along it; one far off left out', () => {
  const stations = readingsOf(file([['B', 'Later', at(trip.length * 0.8), 90], ['A', 'Early', at(trip.length * 0.2), 40], ['F', 'Far', at(trip.length * 0.5, 0.5), 300]]), NOW);
  const on = stationsOnRoute(trip, stations);
  assert.deepEqual(on.map((x) => x.station.name), ['Early', 'Later']);
  assert.ok(on[0].s < on[1].s);
});

test('an unhealthy day on the way: the worst, where it starts, and where you end', () => {
  const stations = readingsOf(file([['A', 'Shah Alam', at(trip.length * 0.3), 152], ['B', 'Petaling Jaya', at(trip.length * 0.6), 98]]), NOW);
  const h = hazeOn(trip, stations);
  assert.ok(h.bad);
  assert.equal(h.worst.station.api, 152);
  assert.equal(h.end.name, 'Petaling Jaya');
  assert.ok(h.from > 0 && h.inS > 0);
  // Coming up within a few kilometres: said; once past, not.
  const near = hazeAhead(h, h.from - 3000);
  assert.equal(near.station.api, 152);
  assert.equal(hazeAhead(h, h.from - 20000), null);
  assert.equal(hazeAhead(h, h.from + 5000), null);
});

test('a clear day: nothing to say', () => {
  const h = hazeOn(trip, readingsOf(file([['A', 'Shah Alam', at(trip.length * 0.3), 45]]), NOW));
  assert.equal(h.bad, false);
  assert.equal(hazeOn(trip, []), null);
  assert.ok(UNHEALTHY === 101);
});

test('fetched at most every 20 minutes', async () => {
  clearHaze();
  let asked = 0;
  const fetchImpl = async () => { asked++; return { ok: true, json: async () => file([['A', 'X', at(10), 120]]) }; };
  await loadHaze({ fetchImpl, now: NOW });
  await loadHaze({ fetchImpl, now: NOW + 60e3 });
  assert.equal(asked, 1);
  await loadHaze({ fetchImpl, now: NOW + 21 * 60e3 });
  assert.equal(asked, 2);
  clearHaze();
});
