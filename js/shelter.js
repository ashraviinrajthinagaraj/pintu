// Somewhere to wait out the rain, on a motorbike. When the radar (radar.js)
// shows rain falling on the road ahead, Pintu looks for a petrol station or an
// R&R on your side of the road before it: the last one you can reach with a
// little to spare, so you get as far as you can dry. Never a flyover or an
// underpass: riders stopping under them block the road, and some have been
// killed there. While you wait, the radar is watched, and Pintu says when the
// rain has moved off.

export const LOOK_M = 15000;        // rain this far ahead, or nearer
export const SOON_M = 700;          // nearer than this: just stop somewhere safe
export const SPARE_M = 800;         // reach it this far before the rain
const MIN_AHEAD_M = 300;            // not one you're already passing
const OFF_M = 250;                  // not a detour
const EDGE_M = 300;                 // none before it: one just inside it will do
export const CLEAR_M = 3000;        // no rain this close to where you wait
export const CLEAR_AHEAD_M = 5000;  // nor on this much of the road ahead
export const ARRIVED_M = 120;       // this close and stopped: waiting there
export const LEFT_M = 400;          // this far again: on your way
export const WATCH_MS = 2 * 3600e3; // waited this long: Pintu stops watching

// The best place to shelter, from places along the route ({ along, off, side,
// ... }) and where the rain starts, or null. Not across the road: on the right
// where traffic keeps left (`farSide`, by where along the route; see sides.js).
export function pickShelter(places, { s, rainS, farSide = () => 'right' }) {
  const ok = (places || []).filter((p) => Number.isFinite(p.along) && p.along >= s + MIN_AHEAD_M
    && (p.off ?? 0) <= OFF_M && p.side !== farSide(p.along));
  const before = ok.filter((p) => p.along <= rainS - SPARE_M);
  if (before.length) return before.reduce((a, b) => (b.along > a.along ? b : a));
  return ok.filter((p) => p.along <= rainS + EDGE_M).sort((a, b) => a.along - b.along)[0] || null;
}

// The rain has gone: none near where you wait (`near`, from RadarReader.nearest),
// and none on the next stretch of road (`ahead`, from rainOnRoute, from `s`).
export const rainGone = (near, ahead, s) => !near && (!ahead?.first || ahead.first.s - s > CLEAR_AHEAD_M);
