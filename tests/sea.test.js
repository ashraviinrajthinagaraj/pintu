import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, FERRIES, TERMINALS, crossings, inSingapore, nearestAirport, regionOf, rough, seaFeatures, seaPlan } from '../js/sea.js';

const KL = { lng: 101.6869, lat: 3.1390 };
const KK = { lng: 116.0735, lat: 5.9804 };
const JAKARTA = { lng: 106.8456, lat: -6.2088 };
const SINGAPORE = { lng: 103.8520, lat: 1.2900 };
const LABUAN = { lng: 115.2416, lat: 5.2807 };
const MEDAN = { lng: 98.67, lat: 3.59 };
const PALEMBANG = { lng: 104.75, lat: -2.98 };

test('each place is on its own side of the sea', () => {
  const where = {
    peninsula: [[101.69, 3.14], [102.25, 2.19], [101.39, 3.0], [100.33, 5.41], [99.8, 6.35], [104.16, 2.8], [103.76, 1.46], [104.25, 1.55], [103.85, 1.29], [103.99, 1.36], [98.3, 7.9]],
    borneo: [[116.07, 5.98], [110.34, 1.55], [113.99, 4.39], [114.94, 4.89], [118.07, 5.84], [117.9, 4.25], [115.358, 5.308], [109.33, -0.03], [116.83, -1.27]],
    labuan: [[115.24, 5.28], [115.25, 5.30]],
    batam: [[104.05, 1.13], [104.01, 1.145], [104.12, 1.20], [104.25, 0.72]],
    sumatra: [[98.67, 3.59], [101.45, 1.68], [100.36, -0.95], [104.75, -2.98], [105.75, -5.87]],
    java: [[106.85, -6.21], [107.61, -6.91], [112.75, -7.25], [106.0, -5.93]],
  };
  for (const [region, points] of Object.entries(where)) {
    for (const p of points) assert.equal(regionOf(p), region, `${p} should be ${region}`);
  }
  // Somewhere Pintu doesn't know the island of: left alone.
  for (const p of [[100.5, 13.75], [115.2, -8.65], [121, 14.6], [119.4, -5.14], [104.45, 0.92]]) assert.equal(regionOf(p), null, `${p}`);
  assert.equal(regionOf({ lng: NaN, lat: 1 }), null);
});

test('Singapore is told from Johor, for the border on the way', () => {
  assert.ok(inSingapore([103.82, 1.2645]));
  assert.ok(inSingapore([103.77, 1.44]));
  assert.ok(!inSingapore([103.7885, 1.4697]), 'Stulang Laut is in JB');
  assert.ok(!inSingapore([103.66, 1.416]), 'Puteri Harbour is in Johor');
});

test('every terminal and airport is somewhere Pintu knows', () => {
  for (const [id, t] of Object.entries(TERMINALS)) assert.ok(t.region, id);
  for (const a of AIRPORTS) assert.ok(a.region, a.code);
  // Each ferry joins two different sides.
  for (const f of FERRIES) assert.notEqual(TERMINALS[f.a].region, TERMINALS[f.b].region, f.id);
});

test('along one road there is no sea to cross', () => {
  assert.equal(seaPlan(KL, { lng: 100.33, lat: 5.41 }), null);
  assert.equal(seaPlan({ lng: 110.34, lat: 1.55 }, KK), null);
  assert.equal(seaPlan(KL, SINGAPORE), null);
  assert.equal(seaPlan(KL, { lng: 100.5, lat: 13.75 }), null);
});

test('KL to Kota Kinabalu: no ferry, so the airport', () => {
  const p = seaPlan(KL, KK);
  assert.equal(p.legs, null);
  assert.equal(p.gap, 'seaGapBorneo');
  assert.equal(p.fly.from.code, 'KUL');
  assert.equal(p.fly.to.code, 'BKI');
  assert.match(p.fly.link, /^https:\/\/www\.google\.com\/travel\/flights\?q=Flights%20from%20KUL%20to%20BKI$/);
  assert.equal(seaPlan(KL, LABUAN).gap, 'seaGapBorneo');
  assert.equal(seaPlan(KL, MEDAN).gap, 'seaGapSumatra');
  assert.equal(seaPlan(KK, JAKARTA).gap, 'seaGap');
});

test('KL to Jakarta: drive to Stulang Laut, the boat to Batam, the ship to Jakarta', () => {
  const p = seaPlan(KL, JAKARTA);
  assert.deepEqual(p.legs.map((l) => l.kind), ['road', 'ferry', 'road', 'ferry', 'road']);
  const [drive, boat, taxi, ship, last] = p.legs;
  assert.equal(drive.to, TERMINALS.stulang, 'Johor rather than over the border to Singapore');
  assert.ok(drive.car);
  assert.equal(boat.ferry.id, 'stulang-batam');
  assert.ok(boat.park, 'people only: the car stays in Johor');
  assert.ok(boat.abroad);
  assert.equal(taxi.to, TERMINALS.batuAmpar);
  assert.ok(!taxi.car, 'without the car now');
  assert.equal(ship.ferry.id, 'kelud');
  assert.ok(!ship.park && !ship.abroad);
  assert.ok(last.last);
  assert.ok(p.s > 30 * 3600);
  // A day and a half by sea: flying is offered too.
  assert.equal(p.fly.from.code, 'KUL');
  assert.equal(p.fly.to.code, 'CGK');
});

test('from Singapore, the boat leaves from HarbourFront', () => {
  const p = seaPlan(SINGAPORE, JAKARTA);
  assert.equal(p.legs[1].ferry.id, 'harbourfront-batam');
});

test('the way back runs the other way, the car left on the far side', () => {
  const p = seaPlan(JAKARTA, KL);
  assert.equal(p.legs[0].to, TERMINALS.priok);
  assert.equal(p.legs[1].ferry.id, 'kelud');
  assert.ok(p.legs[1].back);
  assert.ok(p.legs[1].park);
  assert.equal(p.legs.at(-1).car, false);
});

test('to Labuan from KK: by Menumbok, with the car, and a word on the KK ferry', () => {
  const p = seaPlan(KK, LABUAN);
  assert.deepEqual(p.legs.map((l) => l.kind), ['road', 'ferry', 'road']);
  assert.equal(p.legs[0].to, TERMINALS.menumbok);
  assert.ok(p.legs[1].ferry.cars);
  assert.ok(!p.legs[1].park);
  assert.ok(p.legs[2].car);
  assert.equal(p.note, 'seaNoteKk');
  assert.equal(p.fly, null, 'three hours by road and ferry: no need to fly');
});

test('Sumatra to Java over the Sunda Strait', () => {
  const p = seaPlan(PALEMBANG, JAKARTA);
  assert.equal(p.legs[1].ferry.id, 'bakauheni-merak');
  assert.ok(p.legs[2].car);
});

test('no more than two crossings', () => {
  assert.equal(crossings('peninsula', 'sumatra').length, 0);
  assert.ok(crossings('peninsula', 'sumatra', 3).length > 0);
});

test('nearest airport on the same side', () => {
  assert.equal(nearestAirport({ lng: 103.76, lat: 1.50 }).code, 'JHB');
  assert.equal(nearestAirport({ lng: 118.0, lat: 4.3 }).code, 'TWU');
  assert.equal(nearestAirport(LABUAN).code, 'LBU');
});

test('the way on the map: dotted roads, the crossings at sea', () => {
  const p = seaPlan(KL, JAKARTA);
  const f = seaFeatures(p).features;
  const lines = f.filter((x) => x.geometry.type === 'LineString');
  assert.equal(lines.length, 5);
  assert.deepEqual(lines.map((x) => !!x.properties.walk), [true, false, true, false, true]);
  // The ship's line goes by sea, not straight over Bangka.
  assert.ok(lines[3].geometry.coordinates.length > 2);
  assert.equal(f.filter((x) => x.properties.stop).length, 4);
  assert.deepEqual(seaFeatures(null).features, []);
});

test('a guess of a time, given as one', () => {
  assert.equal(rough(7 * 60), 5 * 60);
  assert.equal(rough(1), 5 * 60);
  assert.equal(rough(2 * 3600 + 14 * 60), 2 * 3600 + 10 * 60);
  assert.equal(rough(39 * 3600 + 53 * 60), 40 * 3600);
});

test('no place, no plan', () => {
  assert.equal(regionOf(null), null);
  assert.equal(seaPlan(KL, null), null);
  assert.equal(seaPlan(undefined, KK), null);
});
