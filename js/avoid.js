// Roads to avoid: a road you'd rather never take (one that floods, a hill road
// at night, a jam every evening), kept on the phone and left out of every
// route after. The routing server is given points along it to keep off; a
// road you can't get round (the place you're going is on it) is taken anyway,
// and said so.

import { roadNames } from './instructions.js';
import { pointAt } from './motion.js';

export const AVOID_MAX = 6;          // roads kept
const POINTS_PER_ROAD = 8;           // the server takes 50 at most, all told
const CLEAR_OF_JUNCTION_M = 70;      // near a junction, a point might mean the road across
const EVERY_M = 250;

// The named roads a route goes along: [{ name, metres }].
export function roadsOf(route, { least = 300 } = {}) {
  const ms = route?.maneuvers || [];
  // In the order you'd drive them.
  const totals = new Map();
  ms.forEach((m, i) => {
    const { name, ref } = roadNames(m);
    const label = name || ref;
    if (!label || m.type === 4 || m.type === 5 || m.type === 6) return;
    const from = m.beginDist ?? 0;
    const to = ms[i + 1]?.beginDist ?? route.length;
    totals.set(label, (totals.get(label) || 0) + Math.max(0, to - from));
  });
  return [...totals.entries()].filter(([, metres]) => metres >= least).map(([name, metres]) => ({ name, metres }));
}

// Points along a road where this route goes on it, clear of its junctions:
// [[lng, lat]].
export function pointsAlong(route, name) {
  const ms = route?.maneuvers || [];
  const spans = [];
  ms.forEach((m, i) => {
    const { name: n, ref } = roadNames(m);
    if ((n || ref) !== name) return;
    const from = (m.beginDist ?? 0) + CLEAR_OF_JUNCTION_M;
    const to = (ms[i + 1]?.beginDist ?? route.length) - CLEAR_OF_JUNCTION_M;
    if (to > from) spans.push([from, to]);
  });
  const all = [];
  for (const [from, to] of spans) {
    for (let s = from; s <= to; s += EVERY_M) all.push(s);
    if (to - from < EVERY_M) all.push((from + to) / 2);
  }
  if (!all.length) return [];
  // Spread over the whole of it, at most POINTS_PER_ROAD.
  const pick = all.length <= POINTS_PER_ROAD ? all : Array.from({ length: POINTS_PER_ROAD }, (_, k) => all[Math.round((k * (all.length - 1)) / (POINTS_PER_ROAD - 1))]);
  return [...new Set(pick)].map((s) => pointAt(route, s).map((v) => Math.round(v * 1e6) / 1e6));
}

export function cleanAvoid(list) {
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && typeof r.name === 'string' && r.name && Array.isArray(r.points) && r.points.length)
    .map((r) => ({ name: r.name.slice(0, 80), points: r.points.filter((p) => Array.isArray(p) && p.every(Number.isFinite)).slice(0, POINTS_PER_ROAD) }))
    .filter((r) => r.points.length)
    .slice(-AVOID_MAX);
}

// A road added (taking the place of one by the same name), or taken off.
export function withRoad(list, name, points) {
  return cleanAvoid([...cleanAvoid(list).filter((r) => r.name !== name), { name, points }]);
}
export const withoutRoad = (list, name) => cleanAvoid(list).filter((r) => r.name !== name);

// All the points to keep off, for the routing server.
export const avoidPointsOf = (list) => cleanAvoid(list).flatMap((r) => r.points);

// The roads to avoid that a route still goes along anyway.
export function stillOn(route, list) {
  const names = new Set(roadsOf(route, { least: 1 }).map((r) => r.name));
  return cleanAvoid(list).filter((r) => names.has(r.name)).map((r) => r.name);
}
