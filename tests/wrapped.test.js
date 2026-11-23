import test from 'node:test';
import assert from 'node:assert/strict';
import { EARTH_KM, NSE_KM, farAs, keepYears, mapOf, yearSummary, yearsToTell } from '../js/wrapped.js';
import { cleanTrip } from '../js/trips.js';
import { toPlace } from '../js/search.js';

const at = (y, m, d, h = 9) => new Date(y, m, d, h, 0).getTime();
const trip = (when, km, extra = {}) => cleanTrip({ at: when, km, s: km * 90, slow: km * 10, mode: 'car', to: 'Rumah', ...extra });

// Two squares standing in for states.
const square = (name, w, s, e, n) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } });
const STATES = [square('Selangor', 101, 2.8, 101.9, 3.8), square('Perak', 100.5, 3.8, 101.9, 5.9), square('Sabah', 115.5, 4.2, 119, 7)];

test('a trip keeps where it ended, the states on the way and the town, tidied', () => {
  const t = cleanTrip({ at: 1, km: 5, e: [101.712345, 3.157891], st: ['Selangor', 'Selangor', 'Kuala Lumpur', 7, 'x'.repeat(40)], tw: '  Petaling Jaya ' });
  assert.deepEqual(t.e, [101.712, 3.158]);
  assert.deepEqual(t.st, ['Selangor', 'Kuala Lumpur']);
  assert.equal(t.tw, 'Petaling Jaya');
  const bare = cleanTrip({ at: 1, km: 5, e: [500, 3], st: 'Selangor', tw: 4 });
  assert.equal('e' in bare || 'st' in bare || 'tw' in bare, false);
});

test('a place from search knows its town', () => {
  const f = (p) => ({ geometry: { coordinates: [101.6, 3.1] }, properties: p });
  assert.equal(toPlace(f({ name: 'Jaya One', city: 'Petaling Jaya', countrycode: 'MY' })).town, 'Petaling Jaya');
  assert.equal(toPlace(f({ name: 'Kuala Lumpur', city: 'Kuala Lumpur' })).town, undefined);
});

test('the year: distance, time, places, towns, states, the smoothest month and habits', () => {
  const trips = [
    // January: three marked drives, smooth.
    trip(at(2026, 0, 5, 8), 20, { sc: 95, e: [101.7, 3.15], st: ['Selangor'], tw: 'Shah Alam', to: 'Pejabat' }),
    trip(at(2026, 0, 6, 8), 20, { sc: 91, e: [101.7, 3.15], st: ['Selangor'], tw: 'Shah Alam', to: 'Pejabat' }),
    trip(at(2026, 0, 12, 8), 20, { sc: 93, to: 'Pejabat' }),
    // March: rougher, and further.
    trip(at(2026, 2, 2, 18), 210, { sc: 70, e: [101.1, 4.6], st: ['Selangor', 'Perak'], tw: 'Ipoh', to: 'Rumah Mak', w: true, cost: 40 }),
    trip(at(2026, 2, 3, 18), 30, { sc: 72 }),
    trip(at(2026, 2, 9, 8), 15, { sc: 74, to: 'Rumah Mak' }),
    // No end recorded, but the name is a place the phone knows.
    trip(at(2026, 3, 1, 8), 12, { to: 'Rumah' }),
    // Another year.
    trip(at(2025, 11, 30), 99),
  ];
  const s = yearSummary(trips, 2026, { states: STATES, known: [{ name: 'Rumah', lng: 101.5, lat: 3.0 }] });
  assert.equal(s.trips, 7);
  assert.equal(s.km, 327);
  assert.equal(s.days, 7);
  assert.equal(s.seconds, 327 * 90);
  assert.equal(s.cost, 40);
  assert.equal(s.costAll, false);
  assert.equal(s.workKm, 210);
  assert.deepEqual(s.longest, { km: 210, to: 'Rumah Mak', at: at(2026, 2, 2, 18) });
  assert.deepEqual(s.busiest, { month: 2, km: 255 });
  assert.deepEqual(s.smoothest, { month: 0, score: 93, trips: 3 });
  assert.deepEqual(s.places, [{ name: 'Pejabat', count: 3 }, { name: 'Rumah', count: 2 }, { name: 'Rumah Mak', count: 2 }]);
  assert.deepEqual(s.towns, ['Shah Alam', 'Ipoh']);
  // Perak and Selangor from the trips; the known home is in Selangor too.
  assert.deepEqual(s.states, ['Perak', 'Selangor']);
  assert.deepEqual(s.points, [[101.7, 3.15, 2], [101.5, 3, 2], [101.1, 4.6, 1]]);
  assert.equal(s.monthKm[0], 60);
  assert.equal(s.monthKm.length, 12);
  // Set off in the hour before 8 most often (arriving at 8), on a Monday
  // (5 and 12 January, 2 and 9 March 2026 were Mondays).
  assert.equal(s.hour, 7);
  assert.equal(s.weekday, 1);
  assert.equal(yearSummary(trips, 2024), null);
});

test('a month needs three marked drives to be the smoothest', () => {
  const s = yearSummary([trip(at(2026, 4, 1), 5, { sc: 99 }), trip(at(2026, 4, 2), 5, { sc: 99 })], 2026);
  assert.equal(s.smoothest, null);
  assert.deepEqual(s.busiest, { month: 4, km: 10 });
});

test('years that are over are kept as their summary, and not made smaller as lines drop off', () => {
  const now = at(2027, 0, 10);
  const full = Array.from({ length: 8 }, (_, i) => trip(at(2026, i, 3), 10));
  const kept = keepYears(full, {}, now);
  assert.equal(kept[2026].trips, 8);
  // Nothing new: nothing to save.
  assert.equal(keepYears(full, kept, now), null);
  // Months later, the first lines have gone: the fuller summary stays.
  assert.equal(keepYears(full.slice(3), kept, now), null);
  // This year isn't over: not kept yet. Too few trips: not kept at all.
  assert.equal(keepYears([...Array(6)].map((_, i) => trip(at(2027, 0, 1 + i), 3)), {}, now), null);
  assert.equal(keepYears([trip(at(2026, 1, 1), 3)], {}, now), null);
});

test('the years there is something to tell', () => {
  const now = at(2026, 10, 23);
  const trips = Array.from({ length: 6 }, (_, i) => trip(at(2026, i, 3), 10));
  assert.deepEqual(yearsToTell(trips, {}, now), [2026]);
  assert.deepEqual(yearsToTell(trips.slice(0, 2), {}, now), []);
  assert.deepEqual(yearsToTell(trips, { 2024: { trips: 50 }, 2026: { trips: 1 } }, now), [2026, 2024]);
});

test('how far that is, in terms anyone in Malaysia knows', () => {
  assert.deepEqual(farAs(386), { kind: 'nsePart', pct: 50 });
  assert.deepEqual(farAs(NSE_KM * 3), { kind: 'nse', n: 3 });
  assert.deepEqual(farAs(EARTH_KM * 1.5), { kind: 'earth', n: 1.5 });
});

test('the map: the peninsula unless the year went to Borneo, lit where you drove', () => {
  const m = mapOf(STATES, { lit: ['Selangor'], points: [[101.5, 3.1, 4], [101.1, 4.6, 1]] });
  assert.deepEqual(m.shapes.map((x) => [x.name, x.lit]), [['Selangor', true], ['Perak', false]]);
  assert.equal(m.width, 1000);
  assert.ok(m.height > 1000, 'the peninsula is taller than it is wide');
  assert.equal(m.dots.length, 2);
  assert.ok(m.dots[0].r > m.dots[1].r);
  assert.match(m.shapes[0].d, /^M[\d.]+ [\d.]+L/);
  const east = mapOf(STATES, { lit: ['Sabah'] });
  assert.equal(east.shapes.length, 3);
  assert.ok(east.height < east.width);
});
