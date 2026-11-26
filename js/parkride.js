// Park and ride: driving into KL, or leaving the car at an LRT or MRT station
// on the way and taking the train the rest. Which stations have a Park 'N'
// Ride is in data/parkride.json, checked by hand, each with where that was
// seen; the trains' times come from the journey planner Pintu already uses.

import { haversine } from './geo.js';

const URL_ = './data/parkride.json';
let loading = null;
export function loadParkRide({ fetchImpl = (...a) => fetch(...a) } = {}) {
  loading ||= fetchImpl(URL_)
    .then((res) => {
      if (!res.ok) throw new Error(`parkride ${res.status}`);
      return res.json();
    })
    .then((json) => (json?.stations || []).filter((s) => s?.name && Number.isFinite(s.lat) && Number.isFinite(s.lng)))
    .catch((err) => { loading = null; throw err; });
  return loading;
}

const crow = (a, b) => haversine([a.lng, a.lat], [b.lng, b.lat]);

export const TRIP_LEAST_M = 10000;    // a trip shorter than this: just drive
export const RAIL_NEAR_M = 1000;      // the destination this close to a station: the train gets you there
export const STATION_LEAST_M = 4000;  // a car park closer than this to where you're going isn't worth it
export const DETOUR_MOST = 1.35;      // nor one this far out of the way (as the crow flies)
export const FIRST_PART = 0.75;       // and it's on the first part of the way, not near the end
export const ASK_MOST = 2;            // trains asked for this many of them: each is a request to the planner

// The car parks on the way from `from` to `dest` worth comparing, most nearly
// on the way first; [] when the train doesn't go near where you're going, or
// it's not far enough to bother. `rail`: every station, [name, lat, lng, …].
export function parkRideOn(from, dest, parks, rail) {
  if (!from || !dest || !parks?.length || !rail?.length) return [];
  const whole = crow(from, dest);
  if (whole < TRIP_LEAST_M) return [];
  const served = rail.some((s) => crow({ lat: s[1], lng: s[2] }, dest) <= RAIL_NEAR_M);
  if (!served) return [];
  return parks
    .map((p) => {
      const there = crow(from, p), rest = crow(p, dest);
      return { ...p, there, rest, detour: (there + rest) / whole };
    })
    .filter((p) => p.rest >= STATION_LEAST_M && p.detour <= DETOUR_MOST && p.there <= whole * FIRST_PART)
    .sort((a, b) => a.detour - b.detour);
}

// The ones to ask about (each a request to the journey planner): the one
// nearest where you start, and the one furthest along that's still on the
// way, of those nearly on the way (or just the most nearly, if none is).
export const NEARLY = 1.1;
export function toAsk(list) {
  const near = list.filter((p) => p.detour <= NEARLY);
  if (!near.length) return list.slice(0, 1);
  const first = near.reduce((a, b) => (b.there < a.there ? b : a));
  const last = near.reduce((a, b) => (b.there > a.there ? b : a));
  return first === last ? [first] : [first, last].slice(0, ASK_MOST);
}

export const PARK_S = 6 * 60;         // parking, and walking to the platform

// Which is quickest, given the drive to each car park (`driveS`, seconds, with
// traffic) and the trains from it (`trips`, each { start, end } in ms): the
// first train you'd make once parked, and when it gets you there.
// → [{ …park, driveS, ready, trip, end }] quickest first, those with no train left out.
export function compareParkRide(candidates, now) {
  return candidates
    .map((c) => {
      const ready = now + (c.driveS + PARK_S) * 1000;
      const trip = (c.trips || []).filter((t) => t.start >= ready - 60000).sort((a, b) => a.end - b.end)[0] || null;
      return { ...c, ready, trip, end: trip ? trip.end : null };
    })
    .filter((c) => c.trip)
    .sort((a, b) => a.end - b.end);
}

// How it compares with driving all the way: 'quicker', 'same' or 'slower', by how much (seconds).
export const SAME_S = 3 * 60;
export function verdict(best, driveEnd) {
  const diff = Math.round((driveEnd - best.end) / 1000);
  if (diff >= SAME_S) return { kind: 'quicker', by: diff };
  if (diff <= -SAME_S) return { kind: 'slower', by: -diff };
  return { kind: 'same', by: Math.abs(diff) };
}
