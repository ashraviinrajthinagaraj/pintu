// A crash, noticed: a hard knock felt by the phone as the car stops dead from
// speed. Pintu then asks if you're OK, and if nobody answers in 30 seconds it
// opens the 999 button and wakes whoever you asked to look out for you
// (`server/hub.js`, guards). Nothing leaves the phone unless that happens.
//
// What counts:
// - With the phone's motion sensor: a knock of 3.5 g or more, and within a few
//   seconds of it, from 25 km/h or more to a near stop. A pothole doesn't stop
//   you; braking hard doesn't knock like that; a phone dropped in a parked car
//   wasn't moving.
// - Without one (it never reports): from 50 km/h or more to a stop within
//   2.5 seconds, still stopped 4 seconds later. That's past what brakes do.
import { get, post, linkFor } from './hub.js';
import { load, remove, save } from './store.js';

export const KNOCK_G = 3.5;
export const ANSWER_S = 30;
const G = 9.81;
const FROM_MS = 25 / 3.6;            // with a knock: moving at least this fast before
const STOPPED_MS = 7 / 3.6;          // and this slow after
const KNOCK_WINDOW_MS = 6000;
const FAST_MS = 50 / 3.6;            // without a sensor
const DEAD_MS = 3 / 3.6;
const DEAD_WITHIN_MS = 2500;
const DEAD_FOR_MS = 4000;
const QUIET_MS = 90e3;               // after an answer, not asked again this soon

export class CrashWatch {
  constructor() {
    this.fixes = [];                 // [time, speed m/s], the last 12 seconds
    this.knock = null;               // { time, g }
    this.sensed = false;             // the motion sensor has said anything at all
    this.quietUntil = 0;
    this.pending = null;             // a stop without a sensor, waiting to be sure
  }

  // From the motion sensor: acceleration without gravity, in m/s², or with it.
  motion({ x = 0, y = 0, z = 0 } = {}, time, withGravity = false) {
    this.sensed = true;
    let a = Math.hypot(x, y, z);
    if (withGravity) a = Math.abs(a - G);
    const g = a / G;
    if (g >= KNOCK_G && (!this.knock || time - this.knock.time > 1000 || g > this.knock.g)) this.knock = { time, g };
  }

  // Each GPS fix while driving: true when it looks like a crash.
  fix({ speed, time }) {
    if (speed == null || !Number.isFinite(speed) || !Number.isFinite(time)) return false;
    this.fixes.push([time, speed]);
    while (this.fixes.length && time - this.fixes[0][0] > 12e3) this.fixes.shift();
    if (time < this.quietUntil) return false;
    return this.sensed ? this.withKnock(time, speed) : this.withoutKnock(time, speed);
  }

  withKnock(time, speed) {
    const k = this.knock;
    if (!k || time - k.time > KNOCK_WINDOW_MS || speed > STOPPED_MS) return false;
    const before = this.fixes.filter(([t]) => t <= k.time + 1000 && t >= k.time - 8000).map(([, v]) => v);
    if (!before.length || Math.max(...before) < FROM_MS) return false;
    this.knock = null;
    return true;
  }

  withoutKnock(time, speed) {
    if (this.pending) {
      if (speed > STOPPED_MS) { this.pending = null; return false; }
      if (time - this.pending >= DEAD_FOR_MS) { this.pending = null; return true; }
      return false;
    }
    if (speed > DEAD_MS) return false;
    const fast = this.fixes.some(([t, v]) => v >= FAST_MS && time - t <= DEAD_WITHIN_MS && t < time);
    if (fast) this.pending = time;
    return false;
  }

  // Answered, either way: not asked again for a while.
  answered(now) {
    this.quietUntil = now + QUIET_MS;
    this.knock = null;
    this.pending = null;
  }
}

/* ---------- Whoever looks out for you ---------- */

// The invitation this phone made, if any: { id, key }.
export const myGuard = () => {
  const g = load('guard', null);
  return g && typeof g.id === 'string' && typeof g.key === 'string' ? g : null;
};

export async function startGuard(name, opts) {
  const r = await post('/guard/start', { name }, opts);
  const g = { id: r.id, key: r.key };
  save('guard', g);
  return g;
}

export const guardLink = (g) => linkFor('guard', g.id);
export const guardStatus = (g, opts) => get(`/guard?id=${g.id}&key=${g.key}`, opts);
export const watchGuard = (id, opts) => get(`/guard?id=${id}`, opts);
export const followGuard = (id, sub, lang, opts) => post('/guard/watch', { id, sub: { endpoint: sub.endpoint }, lang }, opts);
export const guardAlert = (g, { pos, name, test = false }, opts) => post('/guard/alert', { id: g.id, key: g.key, pos, name, test }, opts);
export const guardOk = (g, opts) => post('/guard/ok', { id: g.id, key: g.key }, opts);

export async function endGuard(g, opts) {
  remove('guard');
  await post('/guard/end', { id: g.id, key: g.key }, opts).catch(() => {});
}
