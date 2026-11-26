// Long, steep ways down: Genting, Cameron Highlands, Fraser's Hill, Kundasang.
// Riding the brakes all the way down heats them until they stop working well,
// so where one starts is said beforehand, to go down in a low gear and let the
// engine hold the car back. Found in the heights the routing server sends with
// each route (one every 100 m), so nothing more is asked.

import { roadOver } from './routing.js';

// A way down worth saying: 250 m or more at 4% or more on average (Genting,
// Fraser's Hill), or 600 m or more at 2% (the old road down from Cameron
// Highlands to Tapah, the Karak Highway down to Bentong), long enough either
// way to heat the brakes.
export const isLong = (drop, grade) => (drop >= 250 && grade >= 0.04) || (drop >= 600 && grade >= 0.02);
const RISE_OK_M = 30;                // a rise this small on the way down doesn't end it
const SMOOTH = 2;                    // heights averaged this many either side: the map's heights are rough

// The heights smoothed a little: the ground under a bridge or beside a cutting
// makes single heights jump.
function smooth(h) {
  return h.map((_, i) => {
    let sum = 0, n = 0;
    for (let k = Math.max(0, i - SMOOTH); k <= Math.min(h.length - 1, i + SMOOTH); k++) { sum += h[k]; n++; }
    return sum / n;
  });
}

// The long ways down on a route with heights:
// [{ from, to, drop, grade, steepest, road }] (metres along; `steepest` the
// steepest kilometre, as a fraction).
export function descentsOn(route) {
  const raw = route?.heights;
  if (!Array.isArray(raw) || raw.length < 3 || !raw.every(Number.isFinite) || !(route.length > 0)) return [];
  const h = smooth(raw);
  const step = route.length / (h.length - 1);
  const out = [];
  let top = 0, low = 0;
  const close = () => {
    const drop = h[top] - h[low];
    const length = (low - top) * step;
    if (length > 0 && isLong(drop, drop / length)) {
      const from = top * step, to = low * step;
      out.push({ from, to, drop: Math.round(drop), grade: drop / length, steepest: steepest(h, step, top, low), road: roadOver(route, from, to) });
    }
  };
  // From the highest point so far down to the lowest since: going down; a rise
  // of more than RISE_OK_M ends it, and the climb after is followed up to the
  // next top.
  for (let i = 1; i < h.length; i++) {
    if (h[i] < h[low]) { low = i; continue; }
    if (h[i] - h[low] > RISE_OK_M) {
      if (low > top) close();
      top = i; low = i;
      continue;
    }
    if (h[i] >= h[top]) { top = i; low = i; }
  }
  if (low > top) close();
  return out;
}

// The steepest kilometre between two heights, as a fraction.
function steepest(h, step, a, b) {
  const span = Math.max(1, Math.round(1000 / step));
  let best = 0;
  for (let i = a; i + span <= b; i++) best = Math.max(best, (h[i] - h[i + span]) / (span * step));
  return best || (h[a] - h[b]) / Math.max(step, (b - a) * step);
}

// Say it this far before the way down starts.
export const HILL_WARN_M = 600;

// The way down coming up, or just begun: { hill, ahead } or null.
export function descentAhead(list, s) {
  for (const hill of list || []) {
    if (s > hill.to) continue;
    const ahead = hill.from - s;
    if (ahead > HILL_WARN_M) return null;
    if (-ahead > 1000) return null;
    return { hill, ahead };
  }
  return null;
}
