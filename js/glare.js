// The sun in your eyes: where on a route the sun is low and straight ahead
// at the time you'd be driving there, like heading west on the NKVE at 7 in
// the evening. Worked out from where the sun is in the sky (the usual
// astronomy formulas, to well within a degree), so nothing is asked of anyone.

import { angleDiff, bearing } from './geo.js';
import { pointAt } from './motion.js';
import { timeBetween } from './routing.js';
import { roadNames } from './instructions.js';

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440587.5, J2000 = 2451545;
const TILT = 23.4397 * RAD;

// Where the sun is at `ms` seen from a place: `azimuth`, degrees clockwise from
// north, and `elevation`, degrees above the horizon.
export function sunPosition(ms, lat, lng) {
  const d = ms / DAY_MS + J1970 - J2000;                // days since noon on 1 January 2000
  const M = RAD * (357.5291 + 0.98560028 * d);            // the sun's mean anomaly
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;             // its ecliptic longitude
  const dec = Math.asin(Math.sin(TILT) * Math.sin(L));
  const ra = Math.atan2(Math.sin(L) * Math.cos(TILT), Math.cos(L));
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * lng - ra;   // hour angle
  const phi = RAD * lat;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / RAD;
  // Measured from the south, westwards, then turned to from the north, clockwise.
  const fromSouth = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) / RAD;
  return { azimuth: (fromSouth + 180 + 360) % 360, elevation };
}

// Low enough to be under the sun visor and in your eyes, and close enough to
// straight ahead.
export const GLARE_UP_TO = 25;      // degrees above the horizon
export const GLARE_AHEAD = 25;      // degrees either side of where you're going
export const isGlare = (sun, heading) => sun.elevation > 0.5 && sun.elevation <= GLARE_UP_TO && angleDiff(sun.azimuth, heading) <= GLARE_AHEAD;

const STEP_M = 250;
const LOOK_M = 80;           // the way ahead, for which way you're facing
const BRIDGE_M = 800;        // a bend this short out of the sun doesn't end a stretch
const LEAST_M = 1000;        // a stretch shorter than this isn't worth saying

// The stretches of `route`, leaving at `leave`, with the sun low ahead:
// [{ from, to, start, end, road }] (metres along, and the times you'd be at
// each end). `slow`: how much longer than the route's own time the drive takes
// (traffic), spread along it.
export function glareAlong(route, leave, { slow = 1 } = {}) {
  if (!route?.coords?.length || !(route.length > 0)) return [];
  const hits = [];
  for (let s = 0; s < route.length; s += STEP_M) {
    const here = pointAt(route, s);
    const ahead = pointAt(route, Math.min(route.length, s + LOOK_M));
    if (here[0] === ahead[0] && here[1] === ahead[1]) continue;
    const at = leave + timeBetween(route, 0, s) * slow * 1000;
    hits.push({ s, at, glare: isGlare(sunPosition(at, here[1], here[0]), bearing(here, ahead)) });
  }
  const out = [];
  let cur = null;
  for (const h of hits) {
    if (h.glare) {
      if (cur && h.s - cur.to <= BRIDGE_M) { cur.to = h.s + STEP_M; cur.end = h.at; continue; }
      if (cur) out.push(cur);
      cur = { from: h.s, to: h.s + STEP_M, start: h.at, end: h.at };
    }
  }
  if (cur) out.push(cur);
  return out
    .map((g) => ({ ...g, to: Math.min(g.to, route.length), road: mainRoadOver(route, g.from, Math.min(g.to, route.length)) }))
    .filter((g) => g.to - g.from >= LEAST_M);
}

// The road you're on for most of a stretch, by name or number.
function mainRoadOver(route, from, to) {
  const totals = new Map();
  const ms = route.maneuvers || [];
  for (let i = 0; i < ms.length; i++) {
    const a = Math.max(from, ms[i].beginDist ?? 0);
    const b = Math.min(to, ms[i + 1]?.beginDist ?? route.length);
    if (b <= a) continue;
    const { name, ref } = roadNames(ms[i]);
    const label = name || ref;
    if (label) totals.set(label, (totals.get(label) || 0) + (b - a));
  }
  return [...totals.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || '';
}

export const glareMetres = (list) => list.reduce((sum, g) => sum + (g.to - g.from), 0);

// Worth saying: at least this much of the drive into the sun.
export const GLARE_SAY_M = 2000;

// Leaving a little earlier or later, does the sun keep out of your eyes? The
// shift (in minutes) with the least glare, if it's much less: { shift, metres }.
export const SHIFTS = [-60, -30, 30, 60];
export function betterLeave(route, leave, { slow = 1, now = Date.now() } = {}) {
  const base = glareMetres(glareAlong(route, leave, { slow }));
  if (base < GLARE_SAY_M) return null;
  let best = null;
  for (const shift of SHIFTS) {
    const at = leave + shift * 60000;
    if (at < now - 60000) continue;
    const metres = glareMetres(glareAlong(route, at, { slow }));
    if (!best || metres < best.metres || (metres === best.metres && Math.abs(shift) < Math.abs(best.shift))) best = { shift, metres, at };
  }
  return best && best.metres <= base * 0.4 && best.metres < GLARE_SAY_M ? best : null;
}
