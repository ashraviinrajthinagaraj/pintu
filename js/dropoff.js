// Just dropping someone off: where the car can pull in at the place, from
// OpenStreetMap. A car park marked for dropping off and picking up only
// (kiss_ride=yes) near it, or else the place's main entrance, on the building
// it's in (or the building it is), or close by.

import { overpass } from './places.js';
import { CONFIG } from './config.js';
import { haversine } from './geo.js';

const KISS_M = 400;    // a drop-off lane this far from the place still serves it
const MAIN_M = 120;    // a main entrance this close, when the building isn't known
const FAR_M = 450;     // further than this, it's some other place's

export function dropOffQuery(place) {
  const at = `${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;
  const id = /^(way|relation)\/(\d+)$/.exec(place.osm || '');
  const own = !id ? '' : id[1] === 'way' ? `way(${id[2]});` : `rel(${id[2]});way(r);`;
  return '[out:json][timeout:15];'
    + `is_in(${at})->.in;(way(pivot.in)["building"];rel(pivot.in)["building"];way(pivot.in)["aeroway"="terminal"];rel(pivot.in)["aeroway"="terminal"];)->.b;`
    + `(way.b;way(r.b);${own})->.w;`
    + `(node(w.w)["entrance"="main"];node["entrance"="main"](around:${MAIN_M},${at});nwr["amenity"="parking"]["kiss_ride"="yes"](around:${KISS_M},${at}););`
    + 'out tags center 40;';
}

// The best place to pull in: { kind: 'kiss' | 'main', name, lng, lat, distance }, or null.
export function pickDropOff(json, place) {
  const found = [];
  for (const el of json?.elements || []) {
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const t = el.tags || {};
    const kind = t.amenity === 'parking' && t.kiss_ride === 'yes' ? 'kiss' : t.entrance === 'main' ? 'main' : null;
    if (!kind) continue;
    const distance = haversine([place.lng, place.lat], [lng, lat]);
    if (distance > FAR_M) continue;
    found.push({ kind, name: String(t.name || t.ref || '').trim(), lng, lat, distance: Math.round(distance) });
  }
  // A drop-off lane first, then the main entrance; the nearer of each.
  found.sort((a, b) => (a.kind === b.kind ? a.distance - b.distance : a.kind === 'kiss' ? -1 : 1));
  return found[0] || null;
}

const kept = new Map();
export async function fetchDropOff(place, { signal, fetchImpl, servers = CONFIG.overpass } = {}) {
  const key = `${place.lat.toFixed(5)},${place.lng.toFixed(5)}|${place.osm || ''}`;
  if (kept.has(key)) return kept.get(key);
  const json = await overpass(dropOffQuery(place), { signal, fetchImpl, servers });
  if (!json) throw new Error('no server answered');
  const pick = pickDropOff(json, place);
  kept.set(key, pick);
  return pick;
}
