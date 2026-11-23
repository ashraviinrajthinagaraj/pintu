// Balik kampung: rests every two hours, solat and berbuka fitted in, fuel, and the festive rush.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FESTIVALS, festivalNear, isRamadan, planDrive, prayersBetween, restStops } from '../js/kampung.js';
import { prepareTrip } from '../js/routing.js';
import { buildTrip } from './helpers/fixtures.js';

// Straight up the peninsula at 100 km/h, a little over 5 hours.
const route = prepareTrip(buildTrip([101.7, 3.15], [{ to: [101.7, 8.0], type: 1, street: 'E1', kph: 100 }]));
const km = (n) => n * 1000;
const RESTS = [
  { name: 'R&R Awal', kind: 'rnr', along: km(150) },
  { name: 'Hentian', kind: 'layby', along: km(195) },
  { name: 'R&R Tapah', kind: 'rnr', along: km(205) },
  { name: 'R&R Gopeng', kind: 'rnr', along: km(395) },
  { name: 'R&R Sungai Perak', kind: 'rnr', along: km(470) },
];
const at = (h, m = 0) => new Date(2027, 2, 8, h, m).getTime();
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

test('a rest about every two hours, at an R&R over a lay-by, none in the last half hour', () => {
  assert.ok(route.length > km(530) && route.time > 5 * 3600);
  const stops = restStops(route, RESTS);
  assert.deepEqual(stops.map((x) => x.rest?.name), ['R&R Tapah', 'R&R Gopeng']);
  // Nowhere mapped near the mark: the mark itself, to find somewhere safe.
  const bare = restStops(route, []);
  assert.equal(bare.length, 2);
  assert.equal(bare[0].rest, null);
  assert.ok(Math.abs(bare[0].along - km(200)) < 2000);
});

test('the drive with the clock: rests, Zohor at an R&R when it comes in, and the arrival with every stop', () => {
  const plan = planDrive(route, RESTS, { departAt: at(8), prayers: [{ name: 'dhuhr', at: at(13, 10) }, { name: 'asr', at: at(16, 30) }] });
  assert.deepEqual(plan.stops.map((x) => [x.rest.name, x.why.join('+'), hm(x.at)]), [
    ['R&R Tapah', 'rest', '10:03'],
    ['R&R Gopeng', 'rest', '12:17'],
    ['R&R Sungai Perak', 'solat', '13:22'],
  ]);
  assert.equal(plan.stops[2].prayer.name, 'dhuhr');
  // Asar comes in after you'd have arrived: not part of it.
  assert.deepEqual(plan.onWay, []);
  assert.equal(plan.stopped, 20 * 60 + 20 * 60 + 30 * 60);
  assert.equal(hm(plan.arriveAt), hm(at(8) + (route.time + plan.stopped) * 1000));
});

test('a prayer that comes in just before a planned rest is made there', () => {
  const plan = planDrive(route, RESTS, { departAt: at(8), prayers: [{ name: 'dhuhr', at: at(11, 50) }] });
  assert.deepEqual(plan.stops.map((x) => [x.rest.name, x.why.join('+')]), [['R&R Tapah', 'rest'], ['R&R Gopeng', 'rest+solat']]);
});

test('fasting: berbuka at an R&R reached close to Maghrib', () => {
  const plan = planDrive(route, RESTS, { departAt: at(14, 20), fasting: true, prayers: [{ name: 'maghrib', at: at(19, 25) }] });
  const iftar = plan.stops.find((x) => x.why.includes('iftar'));
  assert.equal(iftar.rest.name, 'R&R Sungai Perak');
  assert.ok(Math.abs(iftar.at - at(19, 25)) <= 30 * 60e3, hm(iftar.at));
  // Not fasting: Maghrib is a prayer like the others.
  const plain = planDrive(route, RESTS, { departAt: at(14, 20), prayers: [{ name: 'maghrib', at: at(19, 25) }] });
  assert.ok(!plain.stops.some((x) => x.why.includes('iftar')));
});

test('filling up at the last stop in reach, or an R&R before running low', () => {
  let plan = planDrive(route, RESTS, { departAt: at(8), refillKm: 300 });
  assert.deepEqual(plan.stops.map((x) => x.why.join('+')), ['rest+fuel', 'rest']);
  plan = planDrive(route, RESTS, { departAt: at(8), refillKm: 180 });
  assert.equal(plan.stops[0].rest.name, 'R&R Awal');
  assert.deepEqual(plan.stops[0].why, ['fuel']);
  // Enough to get there: no fuel stop.
  plan = planDrive(route, RESTS, { departAt: at(8), refillKm: 900 });
  assert.ok(!plan.stops.some((x) => x.why.includes('fuel')));
});

test('the festive rush: going home before, the peak days, coming back after', () => {
  const day = (m, d, h = 9) => new Date(2027, m - 1, d, h).getTime();
  assert.deepEqual(festivalNear(day(3, 5)), { key: 'raya', start: day(3, 10, 0), days: 2, phase: 'going', peak: false });
  assert.equal(festivalNear(day(3, 8)).peak, true);
  assert.equal(festivalNear(day(3, 10)).phase, 'during');
  assert.deepEqual([festivalNear(day(3, 12)).phase, festivalNear(day(3, 12)).peak], ['returning', true]);
  assert.equal(festivalNear(day(3, 13)).peak, false);
  assert.equal(festivalNear(day(3, 16)), null);
  assert.equal(festivalNear(day(3, 3)), null);
  assert.equal(festivalNear(day(2, 4)).key, 'cny');
  assert.ok(FESTIVALS.every((f) => /^\d{4}-\d\d-\d\d$/.test(f.date) && f.days >= 1));
});

test('Ramadan, from the Islamic calendar', () => {
  assert.equal(isRamadan(new Date(2027, 1, 20).getTime()), true);
  assert.equal(isRamadan(new Date(2026, 10, 23).getTime()), false);
});

test('prayer times between two moments, from JAKIM\'s month', () => {
  const data = { days: { 8: { fajr: at(5, 55), dhuhr: at(13, 10), asr: at(16, 30), maghrib: at(19, 25), isha: at(20, 35) } } };
  assert.deepEqual(prayersBetween(data, at(8), at(17)).map((p) => p.name), ['dhuhr', 'asr']);
  assert.deepEqual(prayersBetween(null, at(8), at(17)), []);
});
