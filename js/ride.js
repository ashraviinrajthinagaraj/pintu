// Riding a bus or a train somewhere, with the phone saying when to get off. It
// goes by the GPS where it can, and by the timetable where it can't: down in
// the MRT's tunnels there's no GPS, but the train's times (live, where the
// operator shares them) say when it's one stop away.
import { haversine } from './geo.js';

// How close to the stop to say "next stop", by how fast the ride goes between stops.
export const NEAR_M = { bus: 450, train: 1500, metro: 900, tram: 600, ferry: 800, cable: 300, plane: 0, other: 600 };
const DONE_M = 80;                 // at the stop itself: off, or on
const LATE_MS = 3 * 60000;         // a ride's time past, with nothing else to go by: over
const EARLY_MS = 2 * 60000;        // with no stop before it, said this long before arriving

const near = (fix, p) => !!fix && Number.isFinite(p?.lat) && haversine([fix.lng, fix.lat], [p.lng, p.lat]);

// Where you are in a trip: the ride under way or next (by its place among the
// trip's legs), whether to get ready to get off, and how many stops are left.
// `done` holds the rides already over, as the trip goes on.
export function rideState(trip, now, fix, done = new Set()) {
  const legs = trip?.legs || [];
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (leg.kind === 'walk' || done.has(i)) continue;
    const toStop = near(fix, leg.to);
    // Off at the stop, or well past its time.
    if ((toStop !== false && toStop <= DONE_M && now > leg.start) || now > leg.end + LATE_MS) {
      done.add(i);
      continue;
    }
    // On board from its time to leave (a minute's grace for a clock that's out).
    const riding = now >= leg.start - 60000;
    const between = (leg.stops || []).filter((s) => Number.isFinite(s.at));
    const ahead = between.filter((s) => s.at > now);
    // The stop before yours: when the ride reaches it, yours is next.
    const lastBefore = between.at(-1);
    const dueAt = lastBefore ? lastBefore.at : leg.end - EARLY_MS;
    const getOff = riding && ((toStop !== false && toStop <= (NEAR_M[leg.kind] ?? NEAR_M.other)) || now >= dueAt);
    return {
      index: i,
      leg,
      phase: getOff ? 'getoff' : riding ? 'riding' : 'waiting',
      stopsLeft: ahead.length + 1,
      next: legs.slice(i + 1).find((l) => l.kind !== 'walk') || null,
    };
  }
  return { index: -1, leg: null, phase: 'done', stopsLeft: 0, next: null };
}
