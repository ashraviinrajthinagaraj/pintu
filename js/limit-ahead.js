// A lower speed limit coming up on the route: shown beside the limit sign, and
// said once if you're going faster than it, so you can ease off before the sign
// rather than brake at it. Only where both limits are mapped (the one you're
// under and the one ahead): no guessed limits, as everywhere in Pintu.

export const STEP_M = 25;          // the route is looked along this often
export const MIN_DROP_KMH = 10;    // smaller changes aren't worth a word
export const MIN_AHEAD_M = 250;    // looked at least this far ahead
export const MAX_AHEAD_M = 1000;   // and never further
export const LOOK_S = 15;          // about this many seconds ahead at your speed
export const SAY_OVER_KMH = 5;     // said only if you're this much over the new limit

// How far ahead to look at a speed (m/s).
export const lookAhead = (speed) => Math.min(MAX_AHEAD_M, Math.max(MIN_AHEAD_M, (speed || 0) * LOOK_S));

// The first lower limit within reach: { limit, ahead, at } (km/h, metres to
// it, and where it starts along the route), or null. `limitAt(s)` gives the
// mapped limit at a point along the route, or null where none is mapped.
export function lowerLimitAhead(limitAt, s, speed) {
  const now = limitAt(s);
  if (!now) return null;
  const reach = lookAhead(speed);
  for (let d = STEP_M; d <= reach; d += STEP_M) {
    const next = limitAt(s + d);
    if (next == null) continue;
    // Up again, or about the same: no drop yet.
    if (next > now - MIN_DROP_KMH) continue;
    // Back off to where it actually starts, to the metre-ish.
    let lo = s + d - STEP_M, hi = s + d;
    while (hi - lo > 2) {
      const mid = (lo + hi) / 2;
      const m = limitAt(mid);
      if (m != null && m <= now - MIN_DROP_KMH) hi = mid; else lo = mid;
    }
    return { limit: next, ahead: Math.max(0, hi - s), at: hi };
  }
  return null;
}

// Whether to say it: going faster than the new limit by more than a little.
export const worthSaying = (drop, kmh) => !!drop && kmh > drop.limit + SAY_OVER_KMH;
