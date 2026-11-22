// Trails kept on the phone: a hike's route saved with its map for when there's
// no signal, so it opens and guides with none. A route is kept with only what
// it can't work out again (the line, the turns, the heights) and rebuilt on
// opening.
import { cumulative } from './geo.js';
import { takeRouteId } from './routing.js';

export const MAX_TRAILS = 20;
const round6 = (v) => Math.round(v * 1e6) / 1e6;
// The parts of a turn that matter later; the routing server sends many more.
const KEEP = ['type', 'instruction', 'verbal_pre_transition_instruction', 'street_names', 'begin_shape_index', 'end_shape_index', 'length', 'time', 'beginDist', 'timeFromHere', 'travel_mode', 'bearing_after', 'bearing_before'];

export function packRoute(route) {
  return {
    coords: route.coords.map(([x, y]) => [round6(x), round6(y)]),
    maneuvers: route.maneuvers.map((m) => Object.fromEntries(KEEP.filter((k) => m[k] !== undefined).map((k) => [k, m[k]]))),
    time: route.time,
    distanceKm: route.distanceKm,
    heights: route.heights ? route.heights.map((h) => Math.round(h * 10) / 10) : null,
    climb: route.climb || null,
    via: route.via || [],
    hiking: !!route.hiking,
  };
}

export function unpackRoute(p) {
  if (!p || !Array.isArray(p.coords) || p.coords.length < 2 || !Array.isArray(p.maneuvers) || !p.maneuvers.length) return null;
  const cum = cumulative(p.coords);
  return {
    id: takeRouteId(),
    coords: p.coords,
    cum,
    length: cum[cum.length - 1],
    maneuvers: p.maneuvers.map((m) => ({ ...m })),
    time: Number(p.time) || 0,
    distanceKm: Number(p.distanceKm) || cum[cum.length - 1] / 1000,
    hasToll: false,
    tollKm: 0,
    hasHighway: false,
    hasFerry: false,
    via: p.via || [],
    climb: p.climb || null,
    heights: Array.isArray(p.heights) && p.heights.length > 1 ? p.heights : null,
    hiking: !!p.hiking,
    provider: 'saved',
  };
}

// The saved trails as kept in storage, tidied, newest first, at most MAX_TRAILS.
export function cleanTrails(list) {
  if (!Array.isArray(list)) return [];
  const point = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  return list
    .filter((tr) => tr && tr.id && point(tr.to) && point(tr.from) && tr.route && Array.isArray(tr.route.coords))
    .map((tr) => ({
      id: String(tr.id),
      to: { name: String(tr.to.name || ''), lat: tr.to.lat, lng: tr.to.lng },
      from: { name: String(tr.from.name || ''), lat: tr.from.lat, lng: tr.from.lng },
      route: tr.route,
      areaId: tr.areaId ? String(tr.areaId) : null,
      at: Number(tr.at) || 0,
      source: tr.source === 'gpx' ? 'gpx' : 'saved',
    }))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_TRAILS);
}

// The box around a route, with room either side to wander: [west, south, east, north].
export function boxAround(coords, padM = 1200) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of coords) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  const dy = padM / 110574, dx = padM / (111320 * Math.cos((((s + n) / 2) * Math.PI) / 180));
  return [w - dx, s - dy, e + dx, n + dy].map((v) => Math.round(v * 1e5) / 1e5);
}
