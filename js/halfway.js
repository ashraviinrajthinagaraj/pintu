// Meeting someone: a place to eat that's about as far for both of you, by
// drive time, near the middle of the way between you. The middle by time, not
// by distance (half an hour in town isn't half an hour of highway), and the
// places there checked by how long each of you would really drive to them.
import { distanceAfter } from './routing.js';
import { pointAt } from './motion.js';
import { haversine } from './geo.js';

export const MEET_MIN_S = 20 * 60;    // a shorter way: just meet at one end
// The public routing server gives drive times only between places up to
// 150 km apart in a straight line (asked of it, November 2026): each of you
// to a place near the middle, so ends up to about twice that apart.
export const MEET_MAX_M = 280000;
export const MEET_SHOWN = 4;
export const MEET_ASKED = 12;         // places whose drive times are asked for
export const MEET_ENOUGH = 3;         // fewer at the middle: look a bit either side too
const SAME_M = 60;

// The middle of the way by drive time, then a bit either side of it.
export function middles(route) {
  return [0.5, 0.4, 0.6].map((share) => {
    const s = distanceAfter(route, 0, route.time * share);
    const [lng, lat] = pointAt(route, s);
    return { lng, lat, s };
  });
}

// The same place found twice (in the map's tiles and in OpenStreetMap, or
// near two middles): once, as first found.
export function dedupe(places) {
  const out = [];
  for (const p of places) {
    if (out.some((q) => (p.id && q.id === p.id) || (q.name === p.name && haversine([q.lng, q.lat], [p.lng, p.lat]) < SAME_M))) continue;
    out.push(p);
  }
  return out;
}

// The fairest: whoever drives longer drives as little as can be, then the
// least driving between you. `times[i]`: { a, b }, the seconds for each of you
// to place i (null where there's no way).
export function fairest(places, times, shown = MEET_SHOWN) {
  return places.map((p, i) => ({ ...p, a: times[i]?.a, b: times[i]?.b }))
    .filter((p) => Number.isFinite(p.a) && Number.isFinite(p.b))
    .sort((x, y) => Math.max(x.a, x.b) - Math.max(y.a, y.b) || (x.a + x.b) - (y.a + y.b))
    .slice(0, shown);
}
