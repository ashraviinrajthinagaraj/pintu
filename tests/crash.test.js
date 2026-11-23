// A crash noticed: a hard knock as the car stops dead, or (with no motion
// sensor) a stop faster than brakes can manage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CrashWatch, KNOCK_G } from '../js/crash.js';

const kmh = (v) => v / 3.6;
// Feeds fixes [seconds, km/h] and knocks [seconds, g]; the seconds at which it called a crash.
function run(events, watch = new CrashWatch()) {
  const out = [];
  for (const e of events.sort((a, b) => a.t - b.t)) {
    if (e.g != null) watch.motion({ x: e.g * 9.81, y: 0, z: 0 }, e.t * 1000);
    else if (e.quiet) watch.motion({ x: 0.1, y: 0, z: 0 }, e.t * 1000);
    else if (watch.fix({ speed: kmh(e.v), time: e.t * 1000 })) out.push(e.t);
  }
  return out;
}
const drive = (from, to, v) => Array.from({ length: to - from + 1 }, (_, i) => ({ t: from + i, v }));

test('a hard knock as the car stops dead from speed is a crash', () => {
  const events = [{ t: 0, quiet: true }, ...drive(0, 10, 60), { t: 10.4, g: 6 }, ...drive(11, 20, 0)];
  assert.deepEqual(run(events), [11]);
});

test('a knock while carrying on (a pothole), or braking hard without one, is not', () => {
  assert.deepEqual(run([{ t: 0, quiet: true }, ...drive(0, 20, 60), { t: 10.4, g: 5 }]), []);
  // Stopping hard at lights: from 60 to 0 in two seconds, no knock.
  assert.deepEqual(run([{ t: 0, quiet: true }, ...drive(0, 10, 60), { t: 11, v: 30 }, ...drive(12, 20, 0)]), []);
  // A gentle knock (a door shut) as you pull up.
  assert.deepEqual(run([{ t: 0, quiet: true }, ...drive(0, 10, 40), { t: 10.4, g: KNOCK_G - 1 }, ...drive(11, 20, 0)]), []);
});

test('a phone dropped in a car that was barely moving is not', () => {
  assert.deepEqual(run([{ t: 0, quiet: true }, ...drive(0, 10, 10), { t: 10.4, g: 8 }, ...drive(11, 20, 0)]), []);
});

test('a knock long before the stop does not count', () => {
  assert.deepEqual(run([{ t: 0, quiet: true }, ...drive(0, 10, 60), { t: 3, g: 6 }, ...drive(11, 20, 0)]), []);
});

test('without a motion sensor: a stop past what brakes do, and still stopped, is a crash', () => {
  // 80 km/h to nothing in a second, and staying put.
  assert.deepEqual(run([...drive(0, 10, 80), ...drive(11, 20, 0)]), [15]);
  // Hard braking takes longer than 2.5 seconds from 80.
  assert.deepEqual(run([...drive(0, 10, 80), { t: 11, v: 55 }, { t: 12, v: 30 }, { t: 13, v: 8 }, ...drive(14, 25, 0)]), []);
  // Stopped dead, then off again at once: a GPS hiccup.
  assert.deepEqual(run([...drive(0, 10, 80), { t: 11, v: 0 }, { t: 12, v: 0 }, ...drive(13, 20, 70)]), []);
});

test('once answered, not asked again for a while', () => {
  const w = new CrashWatch();
  const events = [{ t: 0, quiet: true }, ...drive(0, 10, 60), { t: 10.4, g: 6 }, ...drive(11, 20, 0)];
  assert.deepEqual(run(events, w), [11]);
  w.answered(21000);
  assert.deepEqual(run([...drive(21, 40, 60), { t: 40.4, g: 6 }, ...drive(41, 50, 0)], w), []);
  assert.deepEqual(run([...drive(200, 210, 60), { t: 210.4, g: 6 }, ...drive(211, 215, 0)], w), [211]);
});

test('acceleration with gravity in it counts only what is beyond gravity', () => {
  const w = new CrashWatch();
  w.motion({ x: 0, y: 0, z: 9.81 * 1.3 }, 0, true);
  assert.equal(w.knock, null);
  w.motion({ x: 0, y: 0, z: 9.81 * 6 }, 1000, true);
  assert.ok(Math.abs(w.knock.g - 5) < 1e-9);
});
