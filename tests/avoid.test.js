import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadsOf, pointsAlong, withRoad, withoutRoad, avoidPointsOf, stillOn, cleanAvoid, AVOID_MAX } from '../js/avoid.js';
import { prepareTrip } from '../js/routing.js';
import { cityTrip } from './helpers/fixtures.js';

test('the named roads on a route, in the order you drive them', () => {
  const route = prepareTrip(cityTrip());
  assert.deepEqual(roadsOf(route).map((r) => r.name), ['Jalan Ampang', 'Jalan Tun Razak', 'Jalan Pinang']);
});

test('points along a road, clear of its junctions, eight at most', () => {
  const route = prepareTrip(cityTrip());
  const pts = pointsAlong(route, 'Jalan Tun Razak');
  assert.ok(pts.length >= 2 && pts.length <= 8, String(pts.length));
  for (const [lng, lat] of pts) {
    assert.ok(Math.abs(lng - 101.71) < 1e-4);
    assert.ok(lat > 3.1505 && lat < 3.1595, String(lat));
  }
  assert.deepEqual(pointsAlong(route, 'Jalan Lain'), []);
});

test('kept: added, replaced, taken off, and only so many', () => {
  let list = withRoad([], 'Jalan A', [[101.7, 3.1]]);
  list = withRoad(list, 'Jalan B', [[101.8, 3.2], [101.81, 3.2]]);
  list = withRoad(list, 'Jalan A', [[101.71, 3.1]]);
  assert.deepEqual(list.map((r) => r.name), ['Jalan B', 'Jalan A']);
  assert.equal(avoidPointsOf(list).length, 3);
  assert.deepEqual(withoutRoad(list, 'Jalan B').map((r) => r.name), ['Jalan A']);
  for (let i = 0; i < 10; i++) list = withRoad(list, `Jalan ${i}`, [[101, 3]]);
  assert.equal(list.length, AVOID_MAX);
  assert.deepEqual(cleanAvoid([{ name: '', points: [[1, 2]] }, { name: 'X', points: [['a', 2]] }, null]), []);
});

test('the avoided roads a route still takes', () => {
  const route = prepareTrip(cityTrip());
  assert.deepEqual(stillOn(route, [{ name: 'Jalan Pinang', points: [[1, 2]] }, { name: 'Jalan Lain', points: [[1, 2]] }]), ['Jalan Pinang']);
});

import { fetchRoutes, resetRouting } from '../js/routing.js';
import { P } from './helpers/fixtures.js';

test('the routing server is told to keep off them; with no way round, the way there anyway, marked', async () => {
  resetRouting();
  const asked = [];
  const providers = [{ name: 'test', url: 'https://route.test/route', method: 'POST' }];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    asked.push(body);
    if (body.exclude_locations && asked.length === 1) return new Response(JSON.stringify({ error_code: 442, error: 'No path could be found' }), { status: 400 });
    return new Response(JSON.stringify({ trip: cityTrip() }));
  };
  const from = { lng: P.a[0], lat: P.a[1] }, to = { lng: P.d[0], lat: P.d[1] };
  const routes = await fetchRoutes({ from, to, mode: 'car', exclude: [[101.71, 3.155]] }, { fetchImpl, providers });
  assert.deepEqual(asked[0].exclude_locations, [{ lat: 3.155, lon: 101.71 }]);
  assert.equal(asked[1].exclude_locations, undefined);
  assert.equal(routes[0].avoidFailed, true);
  resetRouting();
  const walk = [];
  await fetchRoutes({ from, to, mode: 'walk', exclude: [[101.71, 3.155]] }, { fetchImpl: async (u, i) => { walk.push(JSON.parse(i.body)); return new Response(JSON.stringify({ trip: cityTrip() })); }, providers });
  assert.equal(walk[0].exclude_locations, undefined, 'only driving');
});
