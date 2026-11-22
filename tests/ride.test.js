// Riding a bus or a train: when to get ready to get off, by the GPS or the timetable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rideState } from '../js/ride.js';

const t0 = Date.parse('2026-11-23T08:00:00+08:00');
const min = (m) => t0 + m * 60000;
const P = (lng, lat, name = '') => ({ lng, lat, name });
// A walk, the LRT from Kelana Jaya to Pasar Seni (stops every two minutes), a walk, bus 300 on.
const trip = {
  legs: [
    { kind: 'walk', start: min(0), end: min(5), from: P(101.60, 3.11), to: P(101.604, 3.112, 'Kelana Jaya') },
    {
      kind: 'metro', name: 'KJ', start: min(6), end: min(20), from: P(101.604, 3.112, 'Kelana Jaya'), to: P(101.695, 3.142, 'Pasar Seni'),
      stops: [{ name: 'Lembah Subang', at: min(8) }, { name: 'Ara Damansara', at: min(10) }, { name: 'Bangsar', at: min(16) }, { name: 'KL Sentral', at: min(18) }],
    },
    { kind: 'walk', start: min(20), end: min(24), from: P(101.695, 3.142), to: P(101.697, 3.143, 'Pasar Seni bus') },
    { kind: 'bus', name: '300', start: min(25), end: min(40), from: P(101.697, 3.143), to: P(101.73, 3.16, 'Ampang Point'), stops: [] },
  ],
};

test('waiting, then on board, counting the stops by the timetable', () => {
  const done = new Set();
  let st = rideState(trip, min(2), null, done);
  assert.equal(st.phase, 'waiting');
  assert.equal(st.leg.name, 'KJ');
  st = rideState(trip, min(9), null, done);
  assert.equal(st.phase, 'riding');
  assert.equal(st.stopsLeft, 4, 'three stops between and Pasar Seni itself');
  assert.equal(st.next.name, '300');
});

test('underground, with no GPS: one stop away once the train reaches the stop before', () => {
  assert.equal(rideState(trip, min(17.9), null).phase, 'riding');
  const st = rideState(trip, min(18), null);
  assert.equal(st.phase, 'getoff');
  assert.equal(st.stopsLeft, 1);
});

test('by the GPS: near the stop is time to get ready, and at it the ride is over', () => {
  const done = new Set();
  // 700 m out on the LRT, sooner than the timetable said.
  const st = rideState(trip, min(12), { lng: 101.689, lat: 3.140 }, done);
  assert.equal(st.phase, 'getoff');
  // Off at Pasar Seni: on to the bus, which is waited for.
  const next = rideState(trip, min(19), { lng: 101.6951, lat: 3.1421 }, done);
  assert.ok(done.has(1));
  assert.equal(next.leg.name, '300');
  assert.equal(next.phase, 'waiting');
  // A bus with no stops listed: two minutes before it's due.
  assert.equal(rideState(trip, min(38), null, done).phase, 'getoff');
  // Long past the end: the trip's over.
  assert.equal(rideState(trip, min(50), null, done).phase, 'done');
});
