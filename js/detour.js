// What going to a place adds to a drive: from a point on the route before it,
// to it, and on to a point on the route after it, less the drive between those
// two points. Not there and back from one point: on a highway the routing
// server would go on to the next exit and turn round, both ways, so a place a
// kilometre off could seem most of an hour away. For the places near you and
// the stops on the way while there's a route; worth a stop has its own, a pair
// of points for each (see detourAsk in sights.js).

import { pointAt } from './motion.js';
import { bearing } from './geo.js';
import { placeOnRoute } from './places.js';

export const SIDE_M = 15000;     // far enough either side to take in the nearest exit
export const MOST = 9;           // the server times at most 100 pairs: 10 from, 10 to
const SPAN_M = 120000;           // and none more than 150 km apart

// A point on the route, facing the way you're driving.
function at(route, s) {
  const x = Math.min(Math.max(s, 0), route.length);
  const a = pointAt(route, Math.max(0, x - 25)), b = pointAt(route, Math.min(route.length, x + 25));
  const [lng, lat] = pointAt(route, x);
  return { lng, lat, heading: Math.round(bearing(a, b)) };
}

// The questions to ask the routing server: for each group of places close
// together, one point before them all (not behind you) and one after them all.
// A place behind you, or off to one side of it, counts from where you are.
export function detourAsks(route, places, fromS = 0, { side = SIDE_M, most = MOST, span = SPAN_M } = {}) {
  const placed = places.map((p) => ({ p, along: placeOnRoute(route, p, fromS)?.along ?? fromS }))
    .sort((a, b) => a.along - b.along);
  const groups = [];
  for (const x of placed) {
    const g = groups.at(-1);
    if (g && g.length < most && x.along - g[0].along <= span) g.push(x);
    else groups.push([x]);
  }
  return groups.map((g) => {
    const from = at(route, Math.max(fromS, g[0].along - side));
    const to = at(route, Math.min(route.length, g.at(-1).along + side));
    const list = g.map((x) => x.p);
    return { places: list, sources: [from, ...list], targets: [...list, to] };
  });
}

// Seconds each place adds, from the answer to one of those questions; null where not known.
export function detourAdds(rows, n) {
  const past = rows?.[0]?.[n];
  return Array.from({ length: n }, (_, i) => {
    const to = rows?.[0]?.[i], on = rows?.[1 + i]?.[n];
    return [to, on, past].every(Number.isFinite) ? Math.max(0, Math.round(to + on - past)) : null;
  });
}

// All of them, a question at a time, each answer passed on as it comes:
// onPart(Map of id to seconds added so far).
export async function timeDetours(route, places, fromS, { fetchDriveTimes, signal, mode, avoidTolls, onPart } = {}) {
  const adds = new Map();
  for (const ask of detourAsks(route, places, fromS)) {
    if (signal?.aborted) break;
    const rows = await fetchDriveTimes(ask.sources, { targets: ask.targets, signal, mode, avoidTolls }).catch(() => null);
    if (signal?.aborted) break;
    detourAdds(rows, ask.places.length).forEach((s, i) => { if (s != null) adds.set(ask.places[i].id, s); });
    onPart?.(adds);
  }
  return adds;
}
