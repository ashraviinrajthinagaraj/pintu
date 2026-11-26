import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bendsOn, bendSeries, bendAhead, safeSpeed } from '../js/bends.js';
import { parseResponse } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// A road that runs east, then bends (radius r metres) through `turn` degrees
// to the left, then runs on: drawn with a point every 5 degrees, as the routing
// server draws a bend.
function bendTrip({ r = 40, turn = 90, kph = 70, street = 'Jalan Genting' } = {}) {
  const start = [101.70, 3.20];
  const mPerDegLat = 110574, mPerDegLng = 111320 * Math.cos((3.2 * Math.PI) / 180);
  const pts = [];
  const straight = 600;
  pts.push([start[0] + straight / mPerDegLng, start[1]]);
  // Centre of the bend: north of the end of the straight (turning left, from east to north).
  const cx = start[0] + straight / mPerDegLng, cy = start[1] + r / mPerDegLat;
  for (let a = 5; a <= turn; a += 5) {
    const th = (-90 + a) * (Math.PI / 180);
    pts.push([cx + (r * Math.cos(th)) / mPerDegLng, cy + (r * Math.sin(th)) / mPerDegLat]);
  }
  const last = pts[pts.length - 1];
  const out = ((turn) * Math.PI) / 180;
  pts.push([last[0] + (600 * Math.cos(out)) / mPerDegLng, last[1] + (600 * Math.sin(out)) / mPerDegLat]);
  return parseResponse({ trip: oneRoad(buildTrip(start, pts.map((to) => ({ to, type: 8, street, kph })))) })[0];
}

// All on one road, as the routing server gives it: one step from start to end.
function oneRoad(trip) {
  const ms = trip.legs[0].maneuvers;
  const arrive = ms[ms.length - 1];
  const first = { ...ms[0], end_shape_index: arrive.begin_shape_index, length: ms.reduce((a, m) => a + m.length, 0), time: ms.reduce((a, m) => a + m.time, 0) };
  trip.legs[0].maneuvers = [first, arrive];
  return trip;
}

test('the safe speed round a bend: tighter, slower', () => {
  assert.equal(safeSpeed(30), 30);
  assert.equal(safeSpeed(60), 40);
  assert.equal(safeSpeed(100), 50);
});

test('a hairpin on a 70 km/h hill road: found, which way, how tight and how slow', () => {
  const route = bendTrip({ r: 35, turn: 160 });
  const [b, more] = bendsOn(route);
  assert.equal(more, undefined);
  assert.equal(b.side, 'left');
  assert.ok(b.r >= 30 && b.r <= 45, String(b.r));
  assert.equal(b.speed, 30);
  assert.ok(b.turn >= 120, String(b.turn));
  assert.ok(b.from > 550 && b.from < 650, String(b.from));
  assert.equal(b.road, 'Jalan Genting');
});

test('a gentle curve, or a bend no slower than the road, isn\'t said', () => {
  assert.deepEqual(bendsOn(bendTrip({ r: 300, turn: 60 })), [], 'gentle');
  assert.deepEqual(bendsOn(bendTrip({ r: 60, turn: 90, kph: 40 })), [], 'a 40 km/h road round a 40 km/h bend');
});

test('a turn at a junction is a turn, not a bend', () => {
  // Two straight roads meeting at a right angle, with a turn there.
  const route = parseResponse({ trip: buildTrip([101.70, 3.20], [
    { to: [101.705, 3.20], type: 1, street: 'Jalan A', kph: 70 },
    { to: [101.705, 3.205], type: 15, street: 'Jalan B', kph: 70 },
  ]) })[0];
  assert.deepEqual(bendsOn(route), []);
});

test('bends close together are one series; said 250 m before', () => {
  const series = bendSeries([{ from: 1000, to: 1050, speed: 40 }, { from: 1200, to: 1260, speed: 30 }, { from: 2000, to: 2040, speed: 40 }]);
  assert.equal(series.length, 2);
  assert.deepEqual([series[0].from, series[0].to, series[0].speed, series[0].bends.length], [1000, 1260, 30, 2]);
  assert.equal(bendAhead(series, 700), null);
  assert.equal(bendAhead(series, 800).ahead, 200);
  assert.equal(bendAhead(series, 1100).ahead, -100);
  assert.equal(bendAhead(series, 1300), null);
});
