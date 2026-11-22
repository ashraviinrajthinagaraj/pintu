// Trails kept on the phone: a route packed small and rebuilt the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxAround, cleanTrails, packRoute, unpackRoute } from '../js/trails.js';
import { prepareTrip } from '../js/routing.js';
import { cityTrip } from './helpers/fixtures.js';

test('a route packed and unpacked guides the same: its line, turns, times and heights', () => {
  const trip = cityTrip();
  trip.legs[0].elevation = [40, 45, 60, 80];
  const route = prepareTrip(trip);
  route.hiking = true;
  const packed = JSON.parse(JSON.stringify(packRoute(route)));
  assert.ok(JSON.stringify(packed).length < JSON.stringify(route).length);
  const back = unpackRoute(packed);
  assert.notEqual(back.id, route.id, 'a new route, as far as the app can tell');
  assert.equal(back.coords.length, route.coords.length);
  assert.ok(Math.abs(back.length - route.length) < 1);
  assert.deepEqual(back.maneuvers.map((m) => [m.type, m.beginDist, m.timeFromHere]), route.maneuvers.map((m) => [m.type, m.beginDist, m.timeFromHere]));
  assert.equal(back.time, route.time);
  assert.deepEqual(back.heights, [40, 45, 60, 80]);
  assert.equal(back.hiking, true);
  assert.equal(back.provider, 'saved');
  assert.equal(unpackRoute({ coords: [[1, 2]], maneuvers: [] }), null);
});

test('saved trails, tidied, newest first, and the box around one', () => {
  const route = packRoute(prepareTrip(cityTrip()));
  const one = (id, at) => ({ id, at, to: { name: 'Bukit', lat: 3.2, lng: 101.8 }, from: { name: 'Pintu masuk', lat: 3.19, lng: 101.79 }, route });
  const list = cleanTrails([one('a', 1), one('b', 3), { id: 'broken' }, null, one('c', 2)]);
  assert.deepEqual(list.map((t) => t.id), ['b', 'c', 'a']);
  assert.equal(list[0].source, 'saved');
  assert.deepEqual(cleanTrails('nope'), []);
  const box = boxAround([[101.7, 3.1], [101.72, 3.12]], 1000);
  assert.ok(box[0] < 101.7 && box[2] > 101.72 && box[1] < 3.1 && box[3] > 3.12);
  assert.ok(Math.abs((3.1 - box[1]) * 110574 - 1000) < 2);
});
