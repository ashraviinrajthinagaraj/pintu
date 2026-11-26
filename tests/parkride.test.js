import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parkRideOn, compareParkRide, verdict, toAsk, PARK_S } from '../js/parkride.js';

const parks = JSON.parse(readFileSync(new URL('../data/parkride.json', import.meta.url), 'utf8')).stations;
const rail = JSON.parse(readFileSync(new URL('../data/transit.json', import.meta.url), 'utf8')).stations;

const klcc = { lat: 3.1579, lng: 101.7116 };
const shahAlam = { lat: 3.0733, lng: 101.5185 };
const kotaDamansara = { lat: 3.1789, lng: 101.5835 };

test('every park and ride is a station Pintu knows, with where it was seen', () => {
  assert.ok(parks.length >= 25);
  for (const p of parks) {
    assert.ok(p.source, p.name);
    assert.ok(['MRT', 'LRT'].includes(p.kind), p.name);
    assert.ok(rail.some((s) => s[0].replace(/\s/g, '') === p.name.replace(/\s/g, '') && Math.abs(s[1] - p.lat) < 1e-4), p.name);
  }
});

test('from Shah Alam to KLCC: the car parks on the way, most nearly on the way first', () => {
  const on = parkRideOn(shahAlam, klcc, parks, rail);
  assert.ok(on.length >= 2, on.map((p) => p.name).join());
  const names = on.map((p) => p.name);
  assert.ok(names.some((n) => ['Glenmarie', 'Ara Damansara', 'Kelana Jaya'].includes(n)), names.join());
  // Not out of the way (Gombak, Kajang), nor near the end (Maluri is 2 km from KLCC… and the wrong side).
  assert.ok(!names.includes('Gombak') && !names.includes('Sungai Jernih') && !names.includes('Maluri'), names.join());
  for (let i = 1; i < on.length; i++) assert.ok(on[i].detour >= on[i - 1].detour);
});

test('none for a short trip, nor where no train goes near', () => {
  assert.deepEqual(parkRideOn({ lat: 3.14, lng: 101.69 }, klcc, parks, rail), [], 'too short');
  // A kampung far from any station.
  assert.deepEqual(parkRideOn(kotaDamansara, { lat: 3.40, lng: 101.45 }, parks, rail), []);
});

test('comparing: the first train you\'d make once parked, quickest there first', () => {
  const now = Date.parse('2026-11-26T08:00:00+08:00');
  const min = 60000;
  const a = { name: 'A', driveS: 900, trips: [
    { start: now + 18 * min, end: now + 50 * min },   // leaves before you're parked (at 21 min)
    { start: now + 24 * min, end: now + 55 * min },
  ] };
  const b = { name: 'B', driveS: 1200, trips: [{ start: now + 28 * min, end: now + 52 * min }] };
  const c = { name: 'C', driveS: 600, trips: [] };
  const out = compareParkRide([a, b, c], now);
  assert.deepEqual(out.map((x) => x.name), ['B', 'A']);
  assert.equal(out[1].ready, now + (900 + PARK_S) * 1000);
  assert.equal(out[1].end, now + 55 * min);
  assert.deepEqual(verdict(out[0], now + 60 * min), { kind: 'quicker', by: 480 });
  assert.deepEqual(verdict(out[0], now + 53 * min), { kind: 'same', by: 60 });
  assert.deepEqual(verdict(out[0], now + 40 * min), { kind: 'slower', by: 720 });
});

test('asked about: the one nearest the start and the one furthest along, both nearly on the way', () => {
  const asked = toAsk(parkRideOn(shahAlam, klcc, parks, rail)).map((p) => p.name);
  assert.equal(asked.length, 2);
  assert.equal(asked[0], 'Glenmarie');
  assert.equal(asked[1], 'Phileo Damansara', 'on the Federal Highway, 8 km out');
  assert.deepEqual(toAsk([{ name: 'X', detour: 1.3, there: 5 }]).map((p) => p.name), ['X']);
  assert.deepEqual(toAsk([]), []);
});
