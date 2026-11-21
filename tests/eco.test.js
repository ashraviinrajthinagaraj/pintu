import test from 'node:test';
import assert from 'node:assert/strict';
import { climbOf, fuelFactor, MIN_SHARE, thriftiest } from '../js/eco.js';
import { tripPlan } from '../js/vehicle.js';

// A route from stretches of [km, km/h, manoeuvre type].
const route = (stretches, extra = {}) => ({
  distanceKm: stretches.reduce((a, [km]) => a + km, 0),
  maneuvers: stretches.map(([km, kph, type = 8]) => ({ length: km, time: (km / kph) * 3600, type })),
  ...extra,
});
const highway = route([[0.5, 30, 1], [20, 110], [0.5, 30, 10]]);
const trunk = route([[0.5, 30, 1], [17, 70], [0.5, 30, 10]]);
const town = route(Array.from({ length: 20 }, (_, i) => [0.8, 28, i ? 10 : 1]));

test('climbs counted from the heights, ignoring the small wobbles in them', () => {
  assert.deepEqual(climbOf([10, 11, 12, 10, 30, 60, 58, 59, 40, 20]), { up: 50, down: 40 });
  assert.deepEqual(climbOf([5, 6, 5, 6, 5, 6]), { up: 0, down: 0 });
  assert.deepEqual(climbOf([]), { up: 0, down: 0 });
  assert.deepEqual(climbOf(null), { up: 0, down: 0 });
});

test('mixed driving costs what the car says; fast highways, hills, jams and lights cost more', () => {
  const steady = fuelFactor(trunk, null);
  const fast = fuelFactor(highway, null);
  assert.ok(steady < 0.95, `a steady 70 is thrifty: ${steady}`);
  assert.ok(fast > 1.1, `110 pushes a lot of air: ${fast}`);
  const t = fuelFactor(town, null);
  assert.ok(t > 0.9 && t < 1.3, `town is near the car's figure: ${t}`);
  // Up Genting: much more; a jam: more; traffic lights: more.
  assert.ok(fuelFactor({ ...trunk, climb: { up: 600, down: 0 } }, null) > steady * 1.5);
  assert.ok(fuelFactor({ ...trunk, traffic: { delay: 900 } }, null) > steady * 1.15);
  assert.ok(fuelFactor({ ...trunk, lights: 12 }, null) > steady);
  // Kept within reason whatever happens.
  assert.equal(fuelFactor({ ...trunk, climb: { up: 5000, down: 0 } }, null), 2.5);
  assert.equal(fuelFactor({ distanceKm: 0, maneuvers: [] }, null), 1);
});

test('an electric car gets some back braking and downhill; a heavier body uses more on hills', () => {
  const ev = { kind: 'ev' };
  // Down again after going up: some of it back for an electric car, none for petrol.
  assert.ok(fuelFactor({ ...trunk, climb: { up: 300, down: 300 } }, ev) < fuelFactor({ ...trunk, climb: { up: 300, down: 0 } }, ev));
  assert.equal(fuelFactor({ ...trunk, climb: { up: 300, down: 300 } }, null), fuelFactor({ ...trunk, climb: { up: 300, down: 0 } }, null));
  const suv = fuelFactor({ ...trunk, climb: { up: 300, down: 0 } }, { body: 'suv' });
  const hatch = fuelFactor({ ...trunk, climb: { up: 300, down: 0 } }, { body: 'hatchback' });
  assert.ok(suv > hatch);
  // A motorbike's figure is for a motorbike.
  const moto = fuelFactor(highway, null, 'motorcycle');
  assert.ok(moto > 0.8 && moto < 2, String(moto));
});

test('the route using least fuel, and by how much against the fastest', () => {
  const best = thriftiest([highway, trunk], null);
  assert.equal(best.index, 1);
  assert.equal(best.fastest, false);
  assert.ok(best.share > 0.2 && best.share < 0.6, String(best.share));
  // The fastest is the thriftiest too.
  const both = thriftiest([trunk, route([[0.5, 30, 1], [25, 110], [0.5, 30, 10]])], null);
  assert.deepEqual([both.index, both.fastest, both.share], [0, true, 0]);
  // Too close to call: no mark at all.
  const twin = route([[0.5, 30, 1], [17.1, 70], [0.5, 30, 10]]);
  assert.equal(thriftiest([trunk, twin], null), null);
  assert.ok(MIN_SHARE > 0);
  assert.equal(thriftiest([trunk], null), null);
  // "Fastest" counts the traffic when asked to.
  const jammed = { ...highway, time: highway.maneuvers.reduce((a, m) => a + m.time, 0) };
  const slowTrunk = { ...trunk, time: trunk.maneuvers.reduce((a, m) => a + m.time, 0) };
  const r = thriftiest([jammed, slowTrunk], null, 'car', (x) => x.time + (x === jammed ? 3600 : 0));
  assert.equal(r.fastest, true, 'with an hour of jam, the trunk road is quickest and thriftiest');
});

test('the fuel plan for a route uses its own figure', () => {
  const car = { kind: 'petrol', consumption: 7, price: 2.05, range: 500, level: 100 };
  const plain = tripPlan(car, 100);
  assert.equal(plain.used, 7);
  const hilly = tripPlan(car, 100, 1.3);
  assert.ok(Math.abs(hilly.used - 9.1) < 1e-9);
  assert.ok(Math.abs(hilly.cost - 9.1 * 2.05) < 1e-9);
  assert.equal(hilly.rangeAtEnd, 500 - 130);
});
