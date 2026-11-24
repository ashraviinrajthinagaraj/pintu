// The real bus, on a stop's board: where the next bus of each line on the board
// actually is now, from the live feeds the bus layer already reads (transit.js).
// The timetable says when a bus should come; this says where it is. Only buses
// heading this way count, and how long they'll take is a rough guess: the road
// is about a third longer than the straight line, and a city bus averages
// about 18 km/h with its stops.
import { angleDiff, bearing, haversine } from './geo.js';
import { routeOf } from './transit.js';

export const NEAR_M = 10000;        // further than this, it's not the next one here yet
const HERE_M = 150;                 // at the stop, or as good as
const CLOSE_M = 250;                // this close, which way it faces doesn't matter
const UNSURE_M = 1500;              // facing unknown: only this close
const FACING = 75;                  // degrees off pointing at the stop
const ROAD = 1.3;
const KMH = 18;
export const OLD_MS = 3 * 60000;    // seen longer ago than this: said so, no minutes

export const normLine = (s) => String(s || '').toUpperCase().replace(/\s+/g, '');

// The line a bus is on, as its board shows it ("303", "T808").
export const busLine = (v) => normLine(routeOf(v, v.feed).number);

// For each line asked about, the bus of that line coming this way and nearest:
// Map(line → { v, m (metres in a straight line), road, min, here, old }).
export function nextBuses(stop, lines, vehicles, now = Date.now()) {
  const want = new Set(lines.map(normLine).filter(Boolean));
  const out = new Map();
  if (!stop || !want.size) return out;
  const at = [stop.lng, stop.lat];
  for (const v of vehicles || []) {
    if (v.feed?.kind === 'train') continue;
    const line = busLine(v);
    if (!want.has(line)) continue;
    const from = [v.lng, v.lat];
    const m = haversine(from, at);
    if (m > NEAR_M) continue;
    // Stopped with a bearing of 0 says nothing about where it faces.
    const facingKnown = Number.isFinite(v.bearing) && !(v.bearing === 0 && !v.speed);
    const toward = m <= CLOSE_M || (facingKnown ? angleDiff(v.bearing, bearing(from, at)) <= FACING : m <= UNSURE_M);
    if (!toward) continue;
    const had = out.get(line);
    if (had && had.m <= m) continue;
    const road = m * ROAD;
    out.set(line, {
      v, m, road,
      min: Math.max(1, Math.round((road / 1000 / KMH) * 60)),
      here: m <= HERE_M,
      old: now - v.at > OLD_MS,
    });
  }
  return out;
}
