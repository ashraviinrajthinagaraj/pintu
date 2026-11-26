// Sharp bends: on hill and kampung roads, a bend tighter than the road's speed
// suggests, with a safe speed for it. Worked out from the route's own shape
// (the routing server draws a bend with many points), so nothing is asked.
// Turns at junctions aren't bends: those are said as turns already.

import { angleDiff, bearing, haversine } from './geo.js';
import { pointAt } from './motion.js';
import { roadOver } from './routing.js';

const STEP_M = 10;            // the route looked at every 10 m
const SPAN_M = 25;            // a bend's tightness: the circle through points 25 m either side
const TIGHT_M = 90;           // a bend this tight (radius) or tighter is sharp
const TURN_LEAST = 40;        // and turns you at least this much in all
const JUNCTION_M = 45;        // this close to a junction, it's a turn, not a bend
const LATERAL = 2.6;          // m/s² sideways: comfortable, in the wet too
const SLOWER_BY = 20;         // worth saying when it's this much slower than the road (km/h)
const SERIES_M = 300;         // bends this close together are one series

// The radius of the circle through three points (metres), Infinity when straight.
function radius(a, b, c) {
  const ab = haversine(a, b), bc = haversine(b, c), ca = haversine(c, a);
  const s = (ab + bc + ca) / 2;
  const area = Math.sqrt(Math.max(0, s * (s - ab) * (s - bc) * (s - ca)));
  return area < 1e-6 ? Infinity : (ab * bc * ca) / (4 * area);
}

// The safe speed (km/h) round a bend of radius r, down to the nearest 10.
export const safeSpeed = (r) => Math.max(10, Math.floor((Math.sqrt(LATERAL * r) * 3.6) / 10) * 10);

// The road's own speed where it runs (km/h), from the routing server's times.
function roadSpeed(route, s) {
  const ms = route.maneuvers || [];
  let i = 0;
  while (i + 1 < ms.length && (ms[i + 1].beginDist ?? Infinity) <= s) i++;
  const m = ms[i];
  const span = (ms[i + 1]?.beginDist ?? route.length) - (m?.beginDist ?? 0);
  return m && m.time > 0 && span > 0 ? (span / m.time) * 3.6 : null;
}

// The sharp bends on a route: [{ from, at, to, side, turn, r, speed, road }],
// each slower than its road by SLOWER_BY or more.
export function bendsOn(route) {
  if (!route?.coords?.length || !(route.length > 200)) return [];
  const junctions = (route.maneuvers || []).map((m) => m.beginDist).filter(Number.isFinite);
  const nearJunction = (s) => junctions.some((j) => Math.abs(j - s) < JUNCTION_M);
  const out = [];
  let cur = null;
  const close = () => {
    if (!cur) return;
    const turn = angleDiff(cur.inBearing, cur.outBearing);
    const road = roadSpeed(route, cur.at) ?? 60;
    const speed = safeSpeed(cur.r);
    if (turn >= TURN_LEAST && road - speed >= SLOWER_BY) {
      out.push({ from: cur.from, at: cur.at, to: cur.to, side: cur.side, turn: Math.round(turn), r: Math.round(cur.r), speed, road: roadOver(route, cur.from, cur.to) });
    }
    cur = null;
  };
  for (let s = SPAN_M; s <= route.length - SPAN_M; s += STEP_M) {
    const a = pointAt(route, s - SPAN_M), b = pointAt(route, s), c = pointAt(route, s + SPAN_M);
    const r = radius(a, b, c);
    if (r <= TIGHT_M && !nearJunction(s)) {
      const side = ((bearing(b, c) - bearing(a, b) + 540) % 360) - 180 > 0 ? 'right' : 'left';
      if (cur && cur.side === side && s - cur.to <= STEP_M * 2) {
        cur.to = s;
        if (r < cur.r) { cur.r = r; cur.at = s; }
        cur.outBearing = bearing(b, c);
      } else {
        close();
        cur = { from: s, to: s, at: s, r, side, inBearing: bearing(a, b), outBearing: bearing(b, c) };
      }
    } else if (cur && s - cur.to > STEP_M * 2) close();
  }
  close();
  return out;
}

// Bends close together are one series ("selekoh berturut-turut"):
// [{ from, to, bends: [...], speed (the slowest) }].
export function bendSeries(bends) {
  const out = [];
  for (const b of bends) {
    const last = out[out.length - 1];
    if (last && b.from - last.to <= SERIES_M) {
      last.bends.push(b);
      last.to = b.to;
      last.speed = Math.min(last.speed, b.speed);
    } else out.push({ from: b.from, to: b.to, bends: [b], speed: b.speed });
  }
  return out;
}

export const BEND_WARN_M = 250;

// The series coming up within BEND_WARN_M, or begun: { series, ahead }, or null.
export function bendAhead(series, s) {
  for (const g of series || []) {
    if (s > g.to) continue;
    const ahead = g.from - s;
    return ahead <= BEND_WARN_M ? { series: g, ahead } : null;
  }
  return null;
}
