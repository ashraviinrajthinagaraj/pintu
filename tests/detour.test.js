import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detourAsks, detourAdds, timeDetours, SIDE_M } from '../js/detour.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// Straight north from Seremban, about 150 km.
const north = () => parseResponse({ trip: buildTrip([101.94, 2.72], [{ to: [101.94, 4.07], type: 1, street: 'PLUS', kph: 100 }]) })[0];
const km = 1 / 111.195;

test('asked from a point before the places and on to one after, not behind you, each facing the way you go', () => {
  const route = north();
  const near = [
    { id: 'a', lng: 101.95, lat: 2.72 + 40 * km },
    { id: 'b', lng: 101.93, lat: 2.72 + 42 * km },
    // Behind you once you're 30 km in: counts from where you are.
    { id: 'c', lng: 101.95, lat: 2.72 + 10 * km },
  ];
  const [ask, ...more] = detourAsks(route, near, 30000);
  assert.equal(more.length, 0, 'close together: one question');
  assert.deepEqual(ask.places.map((p) => p.id), ['c', 'a', 'b']);
  assert.equal(ask.sources.length, 4);
  assert.equal(ask.targets.length, 4);
  assert.ok(Math.abs(ask.sources[0].lat - (2.72 + 30 * km)) < 0.002, 'from where you are, not 15 km behind');
  assert.ok(Math.abs(ask.targets[3].lat - (2.72 + (42 + SIDE_M / 1000) * km)) < 0.003, '15 km past the last');
  assert.equal(ask.sources[0].heading, 0);
  assert.equal(ask.targets[3].heading, 0);
  assert.deepEqual(ask.sources.slice(1), ask.places);
  assert.deepEqual(ask.targets.slice(0, 3), ask.places);
});

test('no more than nine to a question, and none too far apart', () => {
  const route = north();
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, lng: 101.945, lat: 2.72 + (20 + i) * km }));
  assert.deepEqual(detourAsks(route, many, 0).map((a) => a.places.length), [9, 3]);
  const apart = [{ id: 'x', lng: 101.945, lat: 2.72 + 10 * km }, { id: 'y', lng: 101.945, lat: 2.72 + 140 * km }];
  assert.equal(detourAsks(route, apart, 0).length, 2);
});

test('what each adds: there, and on to after, less the drive between; never less than nothing', () => {
  // From A: to the two places, and straight on to B (1000 s).
  const rows = [[300, 500, 1000], [0, 0, 800], [0, 0, null]];
  assert.deepEqual(detourAdds(rows, 2), [100, null]);
  assert.deepEqual(detourAdds([[100, 1000], [0, 800]], 1), [0]);
  assert.deepEqual(detourAdds(null, 2), [null, null]);
});

test('timed a question at a time, each answer passed on as it comes', async () => {
  const route = north();
  const places = [{ id: 'a', lng: 101.95, lat: 2.72 + 10 * km }, { id: 'b', lng: 101.95, lat: 2.72 + 145 * km }];
  const asked = [];
  const seen = [];
  const fetchDriveTimes = async (sources, { targets }) => {
    asked.push([sources.length, targets.length]);
    // 60 s a kilometre along, 120 s off the road and back on.
    return [[1200, 3000], [0, 1920]];
  };
  const adds = await timeDetours(route, places, 0, { fetchDriveTimes, onPart: (m) => seen.push(m.size) });
  assert.deepEqual(asked, [[2, 2], [2, 2]]);
  assert.deepEqual(seen, [1, 2]);
  assert.equal(adds.get('a'), 120);
});
