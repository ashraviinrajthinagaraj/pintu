import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellKey, TripCells, withTrip, knownAt, knownShare, KNOWN_TIMES } from '../js/familiar.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

const commute = () => parseResponse({ trip: buildTrip([101.60, 3.10], [
  { to: [101.62, 3.10], type: 1, street: 'Jalan A', kph: 50 },
  { to: [101.62, 3.12], type: 10, street: 'Jalan B', kph: 50 },
]) })[0];

// Drive a route once: the stretches noted.
function drive(route) {
  const cells = new TripCells();
  for (let s = 0; s <= route.length; s += 25) {
    const i = route.cum.findIndex((c) => c >= s);
    const a = route.coords[Math.max(0, i - 1)], b = route.coords[Math.max(1, i)];
    const heading = (Math.atan2((b[0] - a[0]) * Math.cos(3.1 * Math.PI / 180), b[1] - a[1]) * 180) / Math.PI;
    cells.add(b[0], b[1], heading);
  }
  return cells.keys;
}

test('a stretch is the same patch of road going the same way', () => {
  assert.equal(cellKey(101.6001, 3.1001, 90), cellKey(101.6003, 3.1002, 100));
  assert.notEqual(cellKey(101.6001, 3.1001, 90), cellKey(101.6001, 3.1001, 270), 'the other way');
  assert.notEqual(cellKey(101.6001, 3.1001, 90), cellKey(101.61, 3.1001, 90), '1 km on');
});

test('known after three drives, not before; noted every 100 m, once a drive', () => {
  const route = commute();
  const keys = drive(route);
  assert.ok(keys.size > 10 && keys.size < 60, String(keys.size));
  let known = {};
  for (let n = 1; n < KNOWN_TIMES; n++) known = withTrip(known, keys);
  assert.equal(knownShare(known, route), 0);
  assert.equal(knownAt(known, route, 1000), false);
  known = withTrip(known, keys);
  assert.ok(knownShare(known, route) > 0.9, String(knownShare(known, route)));
  assert.equal(knownAt(known, route, 1000), true);
});

test('a new way home isn\'t known; nor is the same road the other way', () => {
  const route = commute();
  let known = {};
  for (let n = 0; n < 3; n++) known = withTrip(known, drive(route));
  const back = parseResponse({ trip: buildTrip([101.62, 3.12], [{ to: [101.62, 3.10], type: 1, street: 'Jalan B', kph: 50 }]) })[0];
  assert.ok(knownShare(known, back) < 0.2, String(knownShare(known, back)));
  const elsewhere = parseResponse({ trip: buildTrip([101.70, 3.20], [{ to: [101.72, 3.20], type: 1, street: 'Jalan C', kph: 50 }]) })[0];
  assert.equal(knownShare(known, elsewhere), 0);
});

test('only so much is kept: the least driven go first', () => {
  const known = withTrip({ a: 5, b: 1, c: 3 }, ['d'], 3);
  assert.deepEqual(Object.keys(known).sort(), ['a', 'b', 'c'].filter((k) => k !== 'b').concat('d').sort());
});
