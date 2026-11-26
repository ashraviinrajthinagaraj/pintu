// Landmarks at the turns, the way people give directions: "belok kiri di
// Petronas", "di Masjid Al-Falah". From OpenStreetMap, the places right at each
// corner that you'd see from the road: a petrol station, a mosque, temple or
// church, a fast-food place, a hospital, a police station, a school. Asked
// once per route as you set off; a turn with nothing at its corner is said
// as before.

import { bearing, haversine } from './geo.js';
import { pointAt } from './motion.js';
import { overpass } from './places.js';
import { CONFIG } from './config.js';

// Valhalla's turns: right, sharp right, sharp left, left (and the slight ones).
export const TURN_TYPES = new Set([9, 10, 11, 14, 15, 16]);
const LEFT_TYPES = new Set([14, 15, 16]);
const CORNER_M = 45;          // this close to the junction, it's at the corner
const MAX_TURNS = 60;
const NAME_MAX = 28;          // a name too long to say in passing isn't said

// The kinds worth naming, best first: what stands out from the road.
const KINDS = [
  { test: (t) => t.amenity === 'fuel', name: (t) => t.brand || t.name },
  { test: (t) => t.amenity === 'place_of_worship', name: (t) => t.name },
  { test: (t) => t.amenity === 'fast_food' && !!t.brand, name: (t) => t.brand },
  { test: (t) => t.amenity === 'hospital', name: (t) => t.name },
  { test: (t) => t.amenity === 'police', name: (t) => t.name },
  { test: (t) => t.amenity === 'school', name: (t) => t.name },
];

// The turns on a route: [{ index, lng, lat, s, heading, left }].
export function turnsOf(route) {
  const out = [];
  (route?.maneuvers || []).forEach((m, index) => {
    if (!TURN_TYPES.has(m.type) || !Number.isFinite(m.beginDist) || m.beginDist < 30) return;
    const at = pointAt(route, m.beginDist);
    const before = pointAt(route, Math.max(0, m.beginDist - 40));
    out.push({ index, lng: at[0], lat: at[1], s: m.beginDist, heading: bearing(before, at), left: LEFT_TYPES.has(m.type) });
  });
  return out.slice(0, MAX_TURNS);
}

export function cornersQuery(turns) {
  const kinds = 'fuel|place_of_worship|fast_food|hospital|police|school';
  const parts = turns.map((x) => `nwr["amenity"~"^(${kinds})$"](around:${CORNER_M},${x.lat.toFixed(5)},${x.lng.toFixed(5)});`);
  return `[out:json][timeout:20];(${parts.join('')});out tags center 400;`;
}

// What a place at a corner is called when giving directions, or null.
export function cornerName(tags = {}) {
  const rank = KINDS.findIndex((k) => k.test(tags));
  if (rank < 0) return null;
  const name = (KINDS[rank].name(tags) || '').trim();
  if (!name || name.length > NAME_MAX) return null;
  return { name, rank };
}

export function parseCorners(json) {
  const out = [];
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const named = cornerName(el.tags);
    if (named) out.push({ lng, lat, ...named });
  }
  return out;
}

// For each turn, the landmark at its corner: Map(maneuver index → name). On the
// side you turn to first (it's on the corner you go round), then the other.
export function pickCorners(turns, places) {
  const out = new Map();
  for (const turn of turns) {
    let best = null;
    for (const p of places) {
      const d = haversine([turn.lng, turn.lat], [p.lng, p.lat]);
      if (d > CORNER_M) continue;
      const rel = ((bearing([turn.lng, turn.lat], [p.lng, p.lat]) - turn.heading) + 360) % 360;
      const onLeft = rel > 180;
      const sameSide = d < 8 || onLeft === turn.left;
      const score = (sameSide ? 0 : 10) + p.rank * 2 + d / CORNER_M;
      if (!best || score < best.score) best = { score, name: p.name };
    }
    if (best) out.set(turn.index, best.name);
  }
  // A name at many turns (a chain on every corner) tells you nothing: one
  // turn's worth only, and never the same for two turns in a row.
  const seen = new Map();
  for (const [i, name] of out) seen.set(name, (seen.get(name) || 0) + 1);
  for (const [i, name] of [...out]) if (seen.get(name) > 1 && (out.get(i - 1) === name || out.get(i + 1) === name)) out.delete(i);
  return out;
}

export async function fetchCorners(route, { signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const turns = turnsOf(route);
  if (!turns.length) return new Map();
  const json = await overpass(cornersQuery(turns), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  return pickCorners(turns, parseCorners(json));
}
